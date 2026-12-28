import {
  bookingIsOpen,
  type CreateOrderData,
  type DocumentDetail,
  type DocumentPage,
  type DocumentSummary,
  type OrderListQuery,
  type OrderStatus,
} from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import {
  allocate,
  applyAction,
  assertActive,
  findBooking,
  insertBooking,
  locking,
  lockBooking,
  reviseBooking,
} from "./booking.service";
import type { TenantContext } from "./context.service";
import { readSettings } from "./document-settings.service";
import {
  amounts,
  charges,
  copyLine,
  include as shared,
  priced,
  today,
  toLine,
} from "./document.shared";
import { lockEquipment } from "./inventory-shared";
import { authors, expireDue, lockQuotation, setQuotationStatus } from "./quotation.service";

// Every query here filters by `tenantId` from the authenticated session.

const include = {
  ...shared,
  booking: { select: { id: true, number: true } },
  quotation: { select: { id: true, number: true } },
} satisfies Prisma.RentalOrderInclude;

type Row = Prisma.RentalOrderGetPayload<{ include: typeof include }>;

const toSummary = (row: Row): DocumentSummary<OrderStatus> => ({
  id: row.id,
  number: row.number,
  status: row.status,
  customerId: row.customerId,
  customerName: row.customer.name,
  branchId: row.branchId,
  branchName: row.branch.name,
  startAt: row.startAt.toISOString(),
  endAt: row.endAt.toISOString(),
  quotationDate: null,
  validUntil: null,
  grandTotal: row.grandTotal.toString(),
  createdAt: row.createdAt.toISOString(),
});

async function find(tx: Transaction, tenantId: string, id: string) {
  const row = await tx.rentalOrder.findFirst({ where: { id, tenantId }, include });
  if (!row) throw HttpError.notFound("Rental order not found");
  return row;
}

export async function getOrder(
  { id: tenantId }: TenantContext,
  id: string,
): Promise<DocumentDetail<OrderStatus>> {
  const [row, dispatches, returns] = await Promise.all([
    find(db(), tenantId, id),
    db().dispatch.findMany({
      where: { tenantId, orderId: id },
      select: { id: true, number: true },
      orderBy: { number: "asc" },
    }),
    db().equipmentReturn.findMany({
      where: { tenantId, orderId: id },
      select: { id: true, number: true },
      orderBy: { number: "asc" },
    }),
  ]);
  const names = await authors(
    tenantId,
    row.history.map((entry) => entry.changedById),
  );
  return {
    ...toSummary(row),
    ...amounts(row),
    customerCode: row.customer.code,
    customerPhone: row.customer.phone,
    customerEmail: row.customer.email,
    items: row.items.map((item) => ({
      ...toLine(item),
      dispatched: item.dispatchedQuantity,
      returned: item.returnedQuantity,
    })),
    dispatches,
    returns,
    charges: charges(row.charges),
    taxName: row.taxName,
    notes: row.notes,
    terms: row.terms,
    createdBy: row.createdBy.user.fullName,
    booking: row.booking,
    quotation: row.quotation,
    order: null,
    history: row.history.map((entry) => ({
      to: entry.toStatus,
      by: entry.changedById ? (names.get(entry.changedById) ?? null) : null,
      at: entry.createdAt.toISOString(),
    })),
  };
}

export async function listOrders(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, status, branchId, from, to, sort }: OrderListQuery,
): Promise<DocumentPage<OrderStatus>> {
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const where: Prisma.RentalOrderWhereInput = {
    tenantId,
    status,
    branchId,
    // Rentals running at any time between the two dates.
    startAt: to ? { lt: new Date(new Date(to).getTime() + 24 * 60 * 60 * 1000) } : undefined,
    endAt: from ? { gt: new Date(from) } : undefined,
    OR: text ? [{ number: text }, { customer: { name: text } }] : undefined,
  };
  const orderBy = {
    newest: [{ createdAt: "desc" }, { id: "desc" }],
    date: [{ startAt: "asc" }, { id: "asc" }],
    amount: [{ grandTotal: "desc" }, { id: "desc" }],
  } satisfies Record<OrderListQuery["sort"], Prisma.RentalOrderOrderByWithRelationInput[]>;
  const [rows, total] = await Promise.all([
    db().rentalOrder.findMany({
      where,
      include,
      orderBy: orderBy[sort],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().rentalOrder.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

type OrderFields = Omit<
  Prisma.RentalOrderUncheckedCreateInput,
  "tenantId" | "number" | "createdById" | "items" | "history"
>;

/** Numbers and writes an order. Its booking must already be confirmed in this transaction. */
async function insertOrder(
  tx: Transaction,
  context: TenantContext,
  fields: OrderFields,
  items: Omit<Prisma.RentalOrderItemCreateManyInput, "tenantId" | "orderId">[],
) {
  const tenantId = context.id;
  const tenant = await tx.tenant.update({
    where: { id: tenantId },
    data: { orderNumberNext: { increment: 1 } },
  });
  const order = await tx.rentalOrder.create({
    data: {
      ...fields,
      tenantId,
      number: `RO-${String(tenant.orderNumberNext - 1).padStart(4, "0")}`,
      createdById: context.membershipId,
    },
  });
  await tx.rentalOrderItem.createMany({
    data: items.map((item) => ({ ...item, tenantId, orderId: order.id })),
  });
  await tx.rentalOrderStatusHistory.create({
    data: { tenantId, orderId: order.id, toStatus: "CONFIRMED", changedById: context.membershipId },
  });
  return order.id;
}

/**
 * Makes sure a booking is confirmed and still fits. The order then rests on that reservation:
 * nothing is reserved a second time.
 */
async function secure(tx: Transaction, context: TenantContext, bookingId: string) {
  const booking = await findBooking(tx, context.id, bookingId);
  if (booking.status !== "CONFIRMED") {
    await applyAction(tx, context, booking, "confirm");
    return;
  }
  if (booking.endAt <= new Date()) {
    throw HttpError.conflict("This rental period is already over");
  }
  await assertActive(tx, context.id, booking);
  await allocate(tx, context.id, booking);
}

export async function convertQuotation(context: TenantContext, quotationId: string) {
  const tenantId = context.id;
  await expireDue(tenantId);
  const id = await locking(async (tx) => {
    const quotation = await lockQuotation(tx, tenantId, quotationId);
    if (quotation.order) {
      throw HttpError.conflict(`Already converted to rental order ${quotation.order.number}`);
    }
    if (quotation.status !== "ACCEPTED" || quotation.validUntil < today()) {
      throw HttpError.conflict("Only an accepted quotation that is still valid can be converted");
    }
    const request = {
      customerId: quotation.customerId,
      branchId: quotation.branchId,
      startAt: quotation.startAt.toISOString(),
      endAt: quotation.endAt.toISOString(),
    };

    let bookingId = quotation.bookingId;
    if (bookingId) {
      // Bring the existing reservation in line with what was accepted.
      const current = await lockBooking(tx, tenantId, bookingId);
      if (current.order || !bookingIsOpen(current.status)) {
        throw HttpError.conflict("Its booking has already been ordered, cancelled or completed");
      }
      const sameBranch = current.branchId === quotation.branchId;
      await reviseBooking(tx, tenantId, current, {
        ...request,
        items: quotation.items.map(({ equipmentId, quantity }) => {
          const before = current.items.find((item) => item.equipmentId === equipmentId);
          const chosen = before?.allocations.filter((unit) => unit.chosen) ?? [];
          return {
            equipmentId,
            quantity,
            unitIds: sameBranch ? chosen.slice(0, quantity).map((unit) => unit.unitId) : [],
          };
        }),
      });
      await secure(tx, context, bookingId);
    } else {
      await lockEquipment(
        tx,
        tenantId,
        quotation.items.map((item) => item.equipmentId),
      );
      bookingId = await insertBooking(tx, context, {
        ...request,
        items: quotation.items.map(({ equipmentId, quantity }) => ({ equipmentId, quantity })),
        intent: "CONFIRM",
      });
    }

    // The reservation carries the agreed prices.
    let total = 0;
    for (const item of quotation.items) {
      total += Number(item.amount);
      await tx.bookingItem.updateMany({
        where: { tenantId, bookingId, equipmentId: item.equipmentId },
        data: { rate: item.rate, ratePeriod: item.ratePeriod, amount: item.amount },
      });
    }
    await tx.booking.update({
      where: { tenantId_id: { tenantId, id: bookingId } },
      data: { totalAmount: total.toFixed(2) },
    });

    const settings = await readSettings(tx, tenantId);
    const terms = [...new Set([quotation.terms, settings.rentalTerms].filter(Boolean))];
    const orderId = await insertOrder(
      tx,
      context,
      {
        ...request,
        ...amounts(quotation),
        bookingId,
        quotationId,
        charges: charges(quotation.charges),
        taxName: quotation.taxName,
        notes: quotation.notes,
        terms: terms.join("\n\n") || null,
      },
      quotation.items.map(copyLine),
    );
    await setQuotationStatus(tx, context, quotationId, "CONVERTED");
    return orderId;
  });
  return getOrder(context, id);
}

/** Straight from a booking, at its agreed rates and the company's current tax. */
export async function createOrder(context: TenantContext, data: CreateOrderData) {
  const tenantId = context.id;
  const id = await locking(async (tx) => {
    const current = await lockBooking(tx, tenantId, data.bookingId);
    if (current.order) {
      throw HttpError.conflict(`Already ordered as ${current.order.number}`);
    }
    if (!bookingIsOpen(current.status)) {
      throw HttpError.conflict(`A ${current.status.toLowerCase()} booking cannot be ordered`);
    }
    await lockEquipment(
      tx,
      tenantId,
      current.items.map((item) => item.equipmentId),
    );
    await secure(tx, context, current.id);

    const settings = await readSettings(tx, tenantId);
    const lines = current.items.map((item) => ({
      equipmentId: item.equipmentId,
      name: item.equipment.name,
      code: item.equipment.code,
      description: item.equipment.description,
      quantity: item.quantity,
      rate: item.rate?.toString() ?? "0",
      ratePeriod: item.ratePeriod ?? ("DAILY" as const),
      discount: "0",
    }));
    const price = priced(
      {
        startAt: current.startAt,
        endAt: current.endAt,
        items: lines,
        charges: [],
        discount: "0",
        taxRate: settings.taxRate,
        securityDeposit: data.securityDeposit ?? "0",
      },
      settings.taxName,
    );
    return insertOrder(
      tx,
      context,
      {
        ...price.columns,
        bookingId: current.id,
        branchId: current.branchId,
        customerId: current.customerId,
        startAt: current.startAt,
        endAt: current.endAt,
        notes: current.notes,
        terms: settings.rentalTerms || null,
      },
      lines.map((line, index) => ({
        ...line,
        position: index + 1,
        rateUnits: price.lines[index]!.units,
        gross: price.lines[index]!.gross,
        discount: price.lines[index]!.discount,
        amount: price.lines[index]!.amount,
      })),
    );
  });
  return getOrder(context, id);
}

/** Only before anything has gone out. Releases the reservation with it. */
export async function cancelOrder(context: TenantContext, id: string) {
  const tenantId = context.id;
  await locking(async (tx) => {
    const { bookingId } = await find(tx, tenantId, id);
    // The booking lock also serialises changes to its order.
    const booking = await lockBooking(tx, tenantId, bookingId);
    const order = await find(tx, tenantId, id);
    if (order.status !== "CONFIRMED" && order.status !== "READY_FOR_DISPATCH") {
      throw HttpError.conflict(
        `An order that is ${order.status.toLowerCase().replaceAll("_", " ")} cannot be cancelled`,
      );
    }
    await tx.rentalOrder.update({
      where: { tenantId_id: { tenantId, id } },
      data: { status: "CANCELLED" },
    });
    await tx.rentalOrderStatusHistory.create({
      data: { tenantId, orderId: id, toStatus: "CANCELLED", changedById: context.membershipId },
    });
    if (bookingIsOpen(booking.status)) await applyAction(tx, context, booking, "cancel");
  });
  return getOrder(context, id);
}
