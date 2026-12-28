import type {
  DispatchData,
  DispatchDetail,
  DispatchListQuery,
  DispatchStatus,
  Fulfilment,
  MovementPage,
  MovementSummary,
} from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { availability } from "./availability.engine";
import { loadStock } from "./availability.service";
import { locking } from "./booking.service";
import type { TenantContext } from "./context.service";
import {
  completeOrder,
  findOrder,
  lockOrder,
  refreshStatus,
  setStatus,
  unit,
  type Order,
} from "./fulfilment.shared";
import { refused } from "./inventory-shared";

// Every query here filters by `tenantId` from the authenticated session.

const isOpen = (status: Order["status"]) => status !== "COMPLETED" && status !== "CANCELLED";

/**
 * For each line, the serialized units that could be handed over now: on the shelf, and not
 * promised to another booking while this rental runs.
 */
async function handable(tx: Transaction, tenantId: string, order: Order) {
  const ids = order.items.map((item) => item.equipmentId);
  const equipment = await tx.equipment.findMany({ where: { tenantId, id: { in: ids } } });
  const now = Date.now();
  const span = { start: now, end: Math.max(order.endAt.getTime(), now + 60_000) };
  const stock = await loadStock(
    tx,
    { tenantId, branchId: order.branchId, span, excludeBookingId: order.bookingId },
    equipment,
  );
  const shelf = await tx.equipmentUnit.findMany({
    where: {
      tenantId,
      branchId: order.branchId,
      equipmentId: { in: ids },
      status: { in: ["AVAILABLE", "RESERVED"] },
    },
    orderBy: { assetNumber: "asc" },
  });
  const reserved = new Set(
    (
      await tx.bookingAllocation.findMany({
        where: { tenantId, item: { bookingId: order.bookingId } },
        select: { unitId: true },
      })
    ).map((row) => row.unitId),
  );
  return new Map(
    equipment.map((item) => {
      const free = new Set(availability(span, stock.get(item.id)!).freeUnitIds);
      const units = shelf
        .filter((row) => row.equipmentId === item.id && free.has(row.id))
        .map((row) => ({
          id: row.id,
          assetNumber: row.assetNumber,
          serialNumber: row.serialNumber,
          reserved: reserved.has(row.id),
        }))
        .sort((a, b) => Number(b.reserved) - Number(a.reserved));
      return [item.id, { trackingType: item.trackingType, units }];
    }),
  );
}

const free = (
  stock?: { quantity: number; maintenanceQuantity: number; rentedQuantity: number } | null,
) => (stock ? stock.quantity - stock.maintenanceQuantity - stock.rentedQuantity : 0);

async function onShelf(tx: Transaction, tenantId: string, branchId: string, equipmentId: string) {
  return free(await tx.branchStock.findFirst({ where: { tenantId, branchId, equipmentId } }));
}

export async function getFulfilment(
  { id: tenantId }: TenantContext,
  orderId: string,
): Promise<Fulfilment> {
  const order = await findOrder(db(), tenantId, orderId);
  const [units, out, shelf] = await Promise.all([
    handable(db(), tenantId, order),
    db().dispatchUnit.findMany({
      where: { tenantId, returnItemId: null, item: { dispatch: { orderId } } },
      orderBy: { assetNumber: "asc" },
    }),
    db().branchStock.findMany({
      where: {
        tenantId,
        branchId: order.branchId,
        equipmentId: { in: order.items.map((item) => item.equipmentId) },
      },
    }),
  ]);

  const items = [];
  for (const item of order.items) {
    const entry = units.get(item.equipmentId)!;
    const serialized = entry.trackingType === "SERIALIZED";
    items.push({
      equipmentId: item.equipmentId,
      name: item.name,
      code: item.code,
      trackingType: entry.trackingType,
      ordered: item.quantity,
      dispatched: item.dispatchedQuantity,
      returned: item.returnedQuantity,
      toDispatch: isOpen(order.status) ? item.quantity - item.dispatchedQuantity : 0,
      toReturn: item.dispatchedQuantity - item.returnedQuantity,
      inStock: serialized
        ? entry.units.length
        : free(shelf.find((row) => row.equipmentId === item.equipmentId)),
      availableUnits: serialized ? entry.units : [],
      outUnits: out.filter((row) => row.equipmentId === item.equipmentId).map(unit),
    });
  }
  return {
    orderId: order.id,
    orderNumber: order.number,
    customerName: order.customer.name,
    customerPhone: order.customer.phone,
    branchName: order.branch.name,
    startAt: order.startAt.toISOString(),
    endAt: order.endAt.toISOString(),
    items,
  };
}

export async function createDispatch(context: TenantContext, data: DispatchData) {
  const tenantId = context.id;
  const dispatchedAt = new Date(data.dispatchedAt);
  if (dispatchedAt.getTime() > Date.now() + 5 * 60_000) {
    throw refused("dispatchedAt", "The hand-over cannot be in the future");
  }

  const id = await locking(async (tx) => {
    const { order, booking } = await lockOrder(tx, tenantId, data.orderId);
    if (!isOpen(order.status) || booking.status !== "CONFIRMED") {
      throw HttpError.conflict(`Nothing can be dispatched on ${order.number} any more`);
    }
    const units = await handable(tx, tenantId, order);
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: { dispatchNumberNext: { increment: 1 } },
    });
    const dispatch = await tx.dispatch.create({
      data: {
        tenantId,
        branchId: order.branchId,
        orderId: order.id,
        number: `DN-${String(tenant.dispatchNumberNext - 1).padStart(4, "0")}`,
        dispatchedAt,
        preparedById: context.membershipId,
        dispatchedBy: data.dispatchedBy,
        receivedBy: data.receivedBy || null,
        notes: data.notes || null,
        internalRemarks: data.internalRemarks || null,
        deliveryInstructions: data.deliveryInstructions || null,
      },
    });

    for (const [index, line] of data.items.entries()) {
      const field = `items.${index}`;
      const item = order.items.find((row) => row.equipmentId === line.equipmentId);
      if (!item) throw refused(`${field}.equipmentId`, "This is not on the order");
      const remaining = item.quantity - item.dispatchedQuantity;
      if (line.quantity > remaining) {
        throw refused(`${field}.quantity`, `Only ${remaining} of ${item.name} left to dispatch`);
      }
      const entry = units.get(item.equipmentId)!;
      const chosen = [...new Set(line.unitIds ?? [])];
      const created = await tx.dispatchItem.create({
        data: {
          tenantId,
          dispatchId: dispatch.id,
          equipmentId: item.equipmentId,
          name: item.name,
          code: item.code,
          quantity: line.quantity,
          condition: line.condition,
          accessories: line.accessories || null,
          remarks: line.remarks || null,
        },
      });

      if (entry.trackingType === "SERIALIZED") {
        if (chosen.length !== line.quantity) {
          throw refused(`${field}.unitIds`, `Select ${line.quantity} unit(s) of ${item.name}`);
        }
        const picked = chosen.map((unitId) => entry.units.find((row) => row.id === unitId));
        if (picked.some((row) => !row)) {
          throw refused(`${field}.unitIds`, `A selected unit of ${item.name} is not available`);
        }
        for (const row of picked) {
          await tx.dispatchUnit.create({
            data: {
              tenantId,
              dispatchItemId: created.id,
              equipmentId: item.equipmentId,
              unitId: row!.id,
              assetNumber: row!.assetNumber,
              serialNumber: row!.serialNumber,
            },
          });
        }
        await tx.equipmentUnit.updateMany({
          where: { tenantId, id: { in: chosen } },
          data: { status: "RENTED" },
        });
        await reassign(tx, tenantId, order, item.equipmentId, chosen);
      } else {
        const shelf = await onShelf(tx, tenantId, order.branchId, item.equipmentId);
        if (line.quantity > shelf) {
          throw refused(`${field}.quantity`, `Only ${shelf} of ${item.name} at this branch`);
        }
        const stock = await tx.branchStock.update({
          where: {
            equipmentId_branchId: { equipmentId: item.equipmentId, branchId: order.branchId },
          },
          data: { rentedQuantity: { increment: line.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            equipmentId: item.equipmentId,
            branchId: order.branchId,
            type: "DISPATCH",
            quantity: -line.quantity,
            balanceAfter: stock.quantity - stock.rentedQuantity,
            reason: `Dispatch ${dispatch.number}`,
            createdById: context.membershipId,
          },
        });
      }
      await tx.rentalOrderItem.update({
        where: { id: item.id },
        data: { dispatchedQuantity: { increment: line.quantity } },
      });
    }
    await refreshStatus(tx, context, order.id);
    return dispatch.id;
  });
  return getDispatch(context, id);
}

/** Makes the booking's reserved units match what actually left the building. */
async function reassign(
  tx: Transaction,
  tenantId: string,
  order: Order,
  equipmentId: string,
  unitIds: string[],
) {
  const item = await tx.bookingItem.findFirstOrThrow({
    where: { tenantId, bookingId: order.bookingId, equipmentId },
    include: { allocations: true },
  });
  const handed = new Set(
    (
      await tx.dispatchUnit.findMany({
        where: { tenantId, equipmentId, item: { dispatch: { orderId: order.id } } },
        select: { unitId: true },
      })
    ).map((row) => row.unitId),
  );
  const missing = unitIds.filter((id) => !item.allocations.some((row) => row.unitId === id));
  // Release as many reservations that never left as units were swapped in.
  const spare = item.allocations.filter((row) => !handed.has(row.unitId)).slice(0, missing.length);
  await tx.bookingAllocation.deleteMany({
    where: { tenantId, id: { in: spare.map((row) => row.id) } },
  });
  await tx.bookingAllocation.createMany({
    data: missing.map((unitId) => ({
      tenantId,
      bookingItemId: item.id,
      equipmentId,
      unitId,
      chosen: true,
    })),
    skipDuplicates: true,
  });
}

export async function markReady(context: TenantContext, orderId: string) {
  await locking(async (tx) => {
    const { order } = await lockOrder(tx, context.id, orderId);
    if (order.status !== "CONFIRMED") {
      throw HttpError.conflict("Only a confirmed order can be marked ready for dispatch");
    }
    await setStatus(tx, context, order, "READY_FOR_DISPATCH");
  });
  return { id: orderId };
}

/** For an order whose remaining items will never go out. */
export async function closeOrder(context: TenantContext, orderId: string) {
  await locking(async (tx) => {
    const { order } = await lockOrder(tx, context.id, orderId);
    const dispatched = order.items.reduce((sum, item) => sum + item.dispatchedQuantity, 0);
    const out = order.items.some((item) => item.settledQuantity < item.dispatchedQuantity);
    if (!isOpen(order.status) || dispatched === 0 || out) {
      throw HttpError.conflict(
        "An order can be closed once everything dispatched has been returned and inspected",
      );
    }
    await completeOrder(tx, context, order);
  });
  return { id: orderId };
}

const include = {
  items: { orderBy: { id: "asc" }, include: { units: { orderBy: { assetNumber: "asc" } } } },
  order: { select: { number: true, customer: { select: { name: true } } } },
  branch: { select: { name: true } },
  preparedBy: { select: { user: { select: { fullName: true } } } },
} satisfies Prisma.DispatchInclude;

type Row = Prisma.DispatchGetPayload<{ include: typeof include }>;

const toSummary = (row: Row): MovementSummary<DispatchStatus> => ({
  id: row.id,
  number: row.number,
  status: row.status,
  orderId: row.orderId,
  orderNumber: row.order.number,
  customerName: row.order.customer.name,
  branchName: row.branch.name,
  date: row.dispatchedAt.toISOString(),
  totalItems: row.items.reduce((sum, item) => sum + item.quantity, 0),
});

export async function getDispatch(
  { id: tenantId }: TenantContext,
  id: string,
): Promise<DispatchDetail> {
  const row = await db().dispatch.findFirst({ where: { id, tenantId }, include });
  if (!row) throw HttpError.notFound("Dispatch not found");
  return {
    ...toSummary(row),
    preparedBy: row.preparedBy.user.fullName,
    dispatchedBy: row.dispatchedBy,
    receivedBy: row.receivedBy,
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    notes: row.notes,
    internalRemarks: row.internalRemarks,
    deliveryInstructions: row.deliveryInstructions,
    items: row.items.map((item) => ({
      equipmentId: item.equipmentId,
      name: item.name,
      code: item.code,
      quantity: item.quantity,
      condition: item.condition,
      accessories: item.accessories,
      remarks: item.remarks,
      units: item.units.map(unit),
    })),
  };
}

export async function listDispatches(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, status, branchId, from, to, sort }: DispatchListQuery,
): Promise<MovementPage<DispatchStatus>> {
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const where: Prisma.DispatchWhereInput = {
    tenantId,
    status,
    branchId,
    dispatchedAt: { gte: from, lt: to },
    OR: text
      ? [{ number: text }, { order: { number: text } }, { order: { customer: { name: text } } }]
      : undefined,
  };
  const direction = sort === "oldest" ? "asc" : "desc";
  const [rows, total] = await Promise.all([
    db().dispatch.findMany({
      where,
      include,
      orderBy: [{ dispatchedAt: direction }, { id: direction }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().dispatch.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

export async function acknowledge(context: TenantContext, id: string, receivedBy: string) {
  const tenantId = context.id;
  const { count } = await db().dispatch.updateMany({
    where: { id, tenantId, status: "DISPATCHED" },
    data: { status: "ACKNOWLEDGED", receivedBy, acknowledgedAt: new Date() },
  });
  const dispatch = await getDispatch(context, id);
  if (count === 0) throw HttpError.conflict("This delivery is already acknowledged");
  return dispatch;
}
