import type {
  Incident,
  IncidentData,
  IncidentListQuery,
  IncidentPage,
  InspectData,
  MovementPage,
  MovementSummary,
  ReturnData,
  ReturnDetail,
  ReturnListQuery,
  ReturnStatus,
} from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { locking } from "./booking.service";
import type { TenantContext } from "./context.service";
import { lockOrder, refreshStatus, unit } from "./fulfilment.shared";
import { refused } from "./inventory-shared";

// Every query here filters by `tenantId` from the authenticated session.

/** Records that goods are back. Nothing becomes available until they are inspected. */
export async function createReturn(context: TenantContext, data: ReturnData) {
  const tenantId = context.id;
  const returnedAt = new Date(data.returnedAt);
  if (returnedAt.getTime() > Date.now() + 5 * 60_000) {
    throw refused("returnedAt", "The return cannot be in the future");
  }

  const id = await locking(async (tx) => {
    const { order } = await lockOrder(tx, tenantId, data.orderId);
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: { returnNumberNext: { increment: 1 } },
    });
    const record = await tx.equipmentReturn.create({
      data: {
        tenantId,
        branchId: order.branchId,
        orderId: order.id,
        number: `RN-${String(tenant.returnNumberNext - 1).padStart(4, "0")}`,
        returnedAt,
        returnedBy: data.returnedBy || null,
        notes: data.notes || null,
        receivedById: context.membershipId,
      },
    });

    for (const [index, line] of data.items.entries()) {
      const field = `items.${index}`;
      const item = order.items.find((row) => row.equipmentId === line.equipmentId);
      if (!item) throw refused(`${field}.equipmentId`, "This is not on the order");
      const outstanding = item.dispatchedQuantity - item.returnedQuantity;
      if (line.quantity > outstanding) {
        throw refused(
          `${field}.quantity`,
          `Only ${outstanding} of ${item.name} are still with the customer`,
        );
      }
      const created = await tx.equipmentReturnItem.create({
        data: {
          tenantId,
          returnId: record.id,
          equipmentId: item.equipmentId,
          name: item.name,
          code: item.code,
          quantity: line.quantity,
          orderedQuantity: item.quantity,
          dispatchedQuantity: item.dispatchedQuantity,
          previouslyReturned: item.returnedQuantity,
        },
      });
      const equipment = await tx.equipment.findFirstOrThrow({
        where: { id: item.equipmentId, tenantId },
      });
      if (equipment.trackingType === "SERIALIZED") {
        const chosen = [...new Set(line.unitIds ?? [])];
        if (chosen.length !== line.quantity) {
          throw refused(`${field}.unitIds`, `Select ${line.quantity} unit(s) of ${item.name}`);
        }
        const { count } = await tx.dispatchUnit.updateMany({
          where: {
            tenantId,
            unitId: { in: chosen },
            returnItemId: null,
            settledAt: null,
            item: { dispatch: { orderId: order.id } },
          },
          data: { returnItemId: created.id },
        });
        if (count !== chosen.length) {
          throw refused(`${field}.unitIds`, `A selected unit of ${item.name} is not out on hire`);
        }
      }
      await tx.rentalOrderItem.update({
        where: { id: item.id },
        data: { returnedQuantity: { increment: line.quantity } },
      });
    }
    await refreshStatus(tx, context, order.id);
    return record.id;
  });
  return getReturn(context, id);
}

const amount = (value: string | undefined) => value || null;

/** Puts stock where each condition says it belongs. */
export async function inspectReturn(context: TenantContext, id: string, data: InspectData) {
  const tenantId = context.id;
  await locking(async (tx) => {
    const found = await tx.equipmentReturn.findFirst({ where: { id, tenantId } });
    if (!found) throw HttpError.notFound("Return not found");
    const { order } = await lockOrder(tx, tenantId, found.orderId);
    // Read again under the lock, so a return is inspected once.
    const record = await tx.equipmentReturn.findFirstOrThrow({
      where: { id, tenantId },
      include: { items: { include: { units: true, equipment: true } } },
    });
    if (record.status !== "RECEIVED") {
      throw HttpError.conflict("This return has already been inspected");
    }
    if (
      data.items.length !== record.items.length ||
      record.items.some((item) => !data.items.some((line) => line.returnItemId === item.id))
    ) {
      throw refused("items", "Inspect every item on the return");
    }

    const today = new Date(new Date().toISOString().slice(0, 10));
    for (const [index, line] of data.items.entries()) {
      const field = `items.${index}.results`;
      const item = record.items.find((row) => row.id === line.returnItemId)!;
      const serialized = item.equipment.trackingType === "SERIALIZED";
      const total = line.results.reduce((sum, result) => sum + result.quantity, 0);
      if (total !== item.quantity) {
        throw refused(field, `Account for all ${item.quantity} of ${item.name}`);
      }
      if (serialized) {
        const named = new Set(line.results.map((result) => result.unitId));
        if (
          line.results.some((result) => result.quantity !== 1) ||
          named.size !== item.units.length ||
          item.units.some((row) => !named.has(row.unitId))
        ) {
          throw refused(field, `Give a condition for each unit of ${item.name}`);
        }
      }
      const orderItem = order.items.find((row) => row.equipmentId === item.equipmentId)!;

      for (const result of line.results) {
        const missing = result.condition === "MISSING";
        const repair = result.condition !== "GOOD" && !missing;
        const handed = serialized ? item.units.find((row) => row.unitId === result.unitId)! : null;

        let maintenanceId: string | null = null;
        if (repair) {
          const maintenance = await tx.maintenance.create({
            data: {
              tenantId,
              equipmentId: item.equipmentId,
              unitId: handed?.unitId ?? null,
              branchId: record.branchId,
              quantity: result.quantity,
              type: "REPAIR",
              description: `${result.condition.replace("_", " ").toLowerCase()} on return ${record.number}${result.remarks ? `: ${result.remarks}` : ""}`,
              reportedDate: today,
              createdById: context.membershipId,
            },
          });
          maintenanceId = maintenance.id;
        }

        let replacementCost = amount(result.replacementCost);
        if (result.condition !== "GOOD" && !replacementCost && missing) {
          const source = handed
            ? await tx.equipmentUnit.findFirst({ where: { id: handed.unitId, tenantId } })
            : null;
          const unitCost = source?.purchaseCost ?? item.equipment.purchaseCost;
          replacementCost = unitCost ? unitCost.mul(result.quantity).toString() : null;
        }
        await tx.returnInspection.create({
          data: {
            tenantId,
            returnItemId: item.id,
            unitId: handed?.unitId ?? null,
            condition: result.condition,
            quantity: result.quantity,
            remarks: result.remarks || null,
            missingAccessories: result.missingAccessories || null,
            maintenanceId,
            resolution: missing ? "OPEN" : null,
            openQuantity: missing ? result.quantity : 0,
            repairCost: amount(result.repairCost),
            replacementCost,
            potentialCharge: amount(result.potentialCharge),
          },
        });

        if (missing) {
          // Still with the customer: not returned after all, and still counted as rented.
          if (handed) {
            await tx.dispatchUnit.update({
              where: { id: handed.id },
              data: { returnItemId: null },
            });
          }
          await tx.rentalOrderItem.update({
            where: { id: orderItem.id },
            data: { returnedQuantity: { decrement: result.quantity } },
          });
          continue;
        }

        if (handed) {
          await tx.equipmentUnit.update({
            where: { id: handed.unitId },
            data: { status: repair ? "MAINTENANCE" : "AVAILABLE" },
          });
          await tx.dispatchUnit.update({
            where: { id: handed.id },
            data: { settledAt: new Date() },
          });
        } else {
          const stock = await tx.branchStock.update({
            where: {
              equipmentId_branchId: {
                equipmentId: item.equipmentId,
                branchId: record.branchId,
              },
            },
            data: {
              rentedQuantity: { decrement: result.quantity },
              maintenanceQuantity: repair ? { increment: result.quantity } : undefined,
            },
          });
          await tx.stockMovement.create({
            data: {
              tenantId,
              equipmentId: item.equipmentId,
              branchId: record.branchId,
              type: "RETURN",
              quantity: result.quantity,
              balanceAfter: stock.quantity - stock.rentedQuantity,
              reason: `Return ${record.number}`,
              createdById: context.membershipId,
            },
          });
        }
        await tx.rentalOrderItem.update({
          where: { id: orderItem.id },
          data: { settledQuantity: { increment: result.quantity } },
        });
        await recover(tx, tenantId, order.id, item.equipmentId, handed?.unitId, result.quantity);
      }
    }

    await tx.equipmentReturn.update({
      where: { id },
      data: { status: "INSPECTED", inspectedById: context.membershipId, inspectedAt: new Date() },
    });
    await refreshStatus(tx, context, order.id);
  });
  return getReturn(context, id);
}

/** Goods that turn up later close the open missing records for them, oldest first. */
async function recover(
  tx: Transaction,
  tenantId: string,
  orderId: string,
  equipmentId: string,
  unitId: string | undefined,
  quantity: number,
) {
  const open = await tx.returnInspection.findMany({
    where: {
      tenantId,
      resolution: "OPEN",
      unitId,
      returnItem: { equipmentId, return: { orderId } },
    },
    orderBy: { createdAt: "asc" },
  });
  let left = quantity;
  for (const record of open) {
    if (left === 0) break;
    const found = Math.min(left, record.openQuantity);
    left -= found;
    await tx.returnInspection.update({
      where: { id: record.id },
      data: {
        openQuantity: record.openQuantity - found,
        resolution: record.openQuantity === found ? "RECOVERED" : "OPEN",
      },
    });
  }
}

const include = {
  items: {
    orderBy: { id: "asc" },
    include: {
      equipment: { select: { trackingType: true } },
      units: { orderBy: { assetNumber: "asc" } },
      inspections: { orderBy: { id: "asc" } },
    },
  },
  order: { select: { number: true, customer: { select: { name: true } } } },
  branch: { select: { name: true } },
  receivedBy: { select: { user: { select: { fullName: true } } } },
  inspectedBy: { select: { user: { select: { fullName: true } } } },
} satisfies Prisma.EquipmentReturnInclude;

type Row = Prisma.EquipmentReturnGetPayload<{ include: typeof include }>;

const toSummary = (row: Row): MovementSummary<ReturnStatus> => ({
  id: row.id,
  number: row.number,
  status: row.status,
  orderId: row.orderId,
  orderNumber: row.order.number,
  customerName: row.order.customer.name,
  branchName: row.branch.name,
  date: row.returnedAt.toISOString(),
  totalItems: row.items.reduce((sum, item) => sum + item.quantity, 0),
});

export async function getReturn(
  { id: tenantId }: TenantContext,
  id: string,
): Promise<ReturnDetail> {
  const row = await db().equipmentReturn.findFirst({ where: { id, tenantId }, include });
  if (!row) throw HttpError.notFound("Return not found");
  // A unit declared missing is unlinked from the return, so its name is looked up.
  const unitIds = row.items.flatMap((item) => item.inspections.map((entry) => entry.unitId));
  const units = await db().equipmentUnit.findMany({
    where: { tenantId, id: { in: unitIds.filter((value): value is string => !!value) } },
    select: { id: true, assetNumber: true, serialNumber: true },
  });
  return {
    ...toSummary(row),
    receivedBy: row.receivedBy.user.fullName,
    returnedBy: row.returnedBy,
    inspectedBy: row.inspectedBy?.user.fullName ?? null,
    inspectedAt: row.inspectedAt?.toISOString() ?? null,
    notes: row.notes,
    items: row.items.map((item) => {
      const missing = item.inspections
        .filter((entry) => entry.condition === "MISSING")
        .reduce((sum, entry) => sum + entry.quantity, 0);
      return {
        id: item.id,
        equipmentId: item.equipmentId,
        name: item.name,
        code: item.code,
        trackingType: item.equipment.trackingType,
        orderedQuantity: item.orderedQuantity,
        dispatchedQuantity: item.dispatchedQuantity,
        previouslyReturned: item.previouslyReturned,
        quantity: item.quantity,
        outstanding: item.dispatchedQuantity - item.previouslyReturned - item.quantity + missing,
        units: item.units.map(unit),
        results: item.inspections.map((entry) => ({
          id: entry.id,
          unit: units.find((candidate) => candidate.id === entry.unitId) ?? null,
          condition: entry.condition,
          quantity: entry.quantity,
          remarks: entry.remarks,
          missingAccessories: entry.missingAccessories,
        })),
      };
    }),
  };
}

export async function listReturns(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, status, branchId, from, to, sort }: ReturnListQuery,
): Promise<MovementPage<ReturnStatus>> {
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const where: Prisma.EquipmentReturnWhereInput = {
    tenantId,
    status,
    branchId,
    returnedAt: { gte: from, lt: to },
    OR: text
      ? [{ number: text }, { order: { number: text } }, { order: { customer: { name: text } } }]
      : undefined,
  };
  const direction = sort === "oldest" ? "asc" : "desc";
  const [rows, total] = await Promise.all([
    db().equipmentReturn.findMany({
      where,
      include,
      orderBy: [{ returnedAt: direction }, { id: direction }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().equipmentReturn.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

const incidentInclude = {
  maintenance: { select: { status: true } },
  returnItem: {
    include: {
      return: { include: { order: { include: { customer: { select: { name: true } } } } } },
    },
  },
} satisfies Prisma.ReturnInspectionInclude;

export async function listIncidents(
  { id: tenantId }: TenantContext,
  kind: "damage" | "missing",
  { page, pageSize, search }: IncidentListQuery,
): Promise<IncidentPage> {
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const where: Prisma.ReturnInspectionWhereInput = {
    tenantId,
    condition: kind === "missing" ? "MISSING" : { in: ["DAMAGED", "MISSING_PARTS", "MAINTENANCE"] },
    OR: text
      ? [
          { returnItem: { name: text } },
          { returnItem: { return: { number: text } } },
          { returnItem: { return: { order: { number: text } } } },
          { returnItem: { return: { order: { customer: { name: text } } } } },
        ]
      : undefined,
  };
  const [rows, total] = await Promise.all([
    db().returnInspection.findMany({
      where,
      include: incidentInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().returnInspection.count({ where }),
  ]);
  const units = await db().equipmentUnit.findMany({
    where: {
      tenantId,
      id: { in: rows.map((row) => row.unitId).filter((id): id is string => !!id) },
    },
    select: { id: true, assetNumber: true, serialNumber: true },
  });
  const items = rows.map((row): Incident => {
    const record = row.returnItem.return;
    return {
      id: row.id,
      equipmentName: row.returnItem.name,
      equipmentCode: row.returnItem.code,
      unit: units.find((candidate) => candidate.id === row.unitId) ?? null,
      quantity: row.quantity,
      condition: row.condition,
      remarks: row.remarks,
      missingAccessories: row.missingAccessories,
      customerName: record.order.customer.name,
      orderId: record.orderId,
      orderNumber: record.order.number,
      returnId: record.id,
      returnNumber: record.number,
      reportedAt: row.createdAt.toISOString(),
      repairStatus: row.maintenance?.status ?? null,
      resolution: row.resolution,
      openQuantity: row.openQuantity,
      repairCost: row.repairCost?.toString() ?? null,
      replacementCost: row.replacementCost?.toString() ?? null,
      potentialCharge: row.potentialCharge?.toString() ?? null,
      internalRemarks: row.internalRemarks,
    };
  });
  return { items, total, page, pageSize };
}

/** Records estimates for later billing. Nothing is charged to anyone. */
export async function updateIncident(
  { id: tenantId }: TenantContext,
  id: string,
  data: IncidentData,
) {
  const value = (entry: string | undefined) => (entry === undefined ? undefined : entry || null);
  const { count } = await db().returnInspection.updateMany({
    where: { id, tenantId, condition: { not: "GOOD" } },
    data: {
      repairCost: value(data.repairCost),
      replacementCost: value(data.replacementCost),
      potentialCharge: value(data.potentialCharge),
      internalRemarks: value(data.internalRemarks),
    },
  });
  if (count === 0) throw HttpError.notFound("Record not found");
  return { id };
}

/** Gives up on missing goods: they leave the books and stop holding the order open. */
export async function writeOff(context: TenantContext, id: string) {
  const tenantId = context.id;
  await locking(async (tx) => {
    const where = { id, tenantId, condition: "MISSING" as const };
    const found = await tx.returnInspection.findFirst({
      where,
      include: { returnItem: { include: { return: true } } },
    });
    if (!found) throw HttpError.notFound("Record not found");
    const { order } = await lockOrder(tx, tenantId, found.returnItem.return.orderId);
    const record = await tx.returnInspection.findFirstOrThrow({ where });
    const { equipmentId } = found.returnItem;
    const item = order.items.find((row) => row.equipmentId === equipmentId)!;
    // Some may since have been received back.
    const quantity = Math.min(record.openQuantity, item.dispatchedQuantity - item.returnedQuantity);
    if (record.resolution !== "OPEN" || quantity < 1) {
      throw HttpError.conflict("There is nothing left to write off on this record");
    }
    const branchId = order.branchId;

    if (record.unitId) {
      const { count } = await tx.dispatchUnit.updateMany({
        where: {
          tenantId,
          unitId: record.unitId,
          returnItemId: null,
          settledAt: null,
          item: { dispatch: { orderId: order.id } },
        },
        data: { settledAt: new Date() },
      });
      if (count !== 1) throw HttpError.conflict("This unit is no longer out on hire");
      await tx.equipmentUnit.update({ where: { id: record.unitId }, data: { status: "LOST" } });
    } else {
      const stock = await tx.branchStock.update({
        where: { equipmentId_branchId: { equipmentId, branchId } },
        data: { rentedQuantity: { decrement: quantity }, quantity: { decrement: quantity } },
      });
      await tx.stockMovement.create({
        data: {
          tenantId,
          equipmentId,
          branchId,
          type: "WRITE_OFF",
          quantity: -quantity,
          balanceAfter: stock.quantity - stock.rentedQuantity,
          reason: `Missing from ${order.number}`,
          createdById: context.membershipId,
        },
      });
    }
    await tx.rentalOrderItem.update({
      where: { id: item.id },
      data: {
        returnedQuantity: { increment: quantity },
        settledQuantity: { increment: quantity },
      },
    });
    await tx.returnInspection.update({
      where: { id },
      data: { resolution: "WRITTEN_OFF", openQuantity: 0 },
    });
    await refreshStatus(tx, context, order.id);
  });
  return { id };
}
