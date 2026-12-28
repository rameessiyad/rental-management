import {
  bookingIsOpen,
  Permission,
  type DocumentDetail,
  type DocumentPage,
  type DocumentSummary,
  type QuotationData,
  type QuotationListQuery,
  type QuotationStatus,
} from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { availability } from "./availability.engine";
import { loadStock } from "./availability.service";
import { assertActive, locking } from "./booking.service";
import type { TenantContext } from "./context.service";
import { readSettings } from "./document-settings.service";
import { amounts, charges, include as shared, priced, today, toLine } from "./document.shared";
import { refused } from "./inventory-shared";

// Every query here filters by `tenantId` from the authenticated session.

const include = {
  ...shared,
  booking: { select: { id: true, number: true } },
  order: { select: { id: true, number: true } },
} satisfies Prisma.QuotationInclude;

type Row = Prisma.QuotationGetPayload<{ include: typeof include }>;

const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * There is no scheduler: quotations past their validity are marked when they are next looked
 * at. Every read and action starts here.
 */
export async function expireDue(tenantId: string) {
  const due = await db().quotation.findMany({
    where: { tenantId, status: { in: ["SENT", "ACCEPTED"] }, validUntil: { lt: today() } },
    select: { id: true },
  });
  for (const { id } of due) {
    await db().$transaction(async (tx) => {
      const { count } = await tx.quotation.updateMany({
        where: { id, tenantId, status: { in: ["SENT", "ACCEPTED"] } },
        data: { status: "EXPIRED" },
      });
      if (count) {
        await tx.quotationStatusHistory.create({
          data: { tenantId, quotationId: id, toStatus: "EXPIRED" },
        });
      }
    });
  }
}

const toSummary = (row: Row): DocumentSummary<QuotationStatus> => ({
  id: row.id,
  number: row.number,
  status: row.status,
  customerId: row.customerId,
  customerName: row.customer.name,
  branchId: row.branchId,
  branchName: row.branch.name,
  startAt: row.startAt.toISOString(),
  endAt: row.endAt.toISOString(),
  quotationDate: day(row.quotationDate),
  validUntil: day(row.validUntil),
  grandTotal: row.grandTotal.toString(),
  createdAt: row.createdAt.toISOString(),
});

export async function findQuotation(tx: Transaction, tenantId: string, id: string) {
  const row = await tx.quotation.findFirst({ where: { id, tenantId }, include });
  // Another company's quotation is indistinguishable from one that does not exist.
  if (!row) throw HttpError.notFound("Quotation not found");
  return row;
}

/** Locks the quotation, so two changes to it happen one after the other. */
export async function lockQuotation(tx: Transaction, tenantId: string, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "quotations"
    WHERE "tenant_id" = ${tenantId}::uuid AND "id" = ${id}::uuid FOR UPDATE`;
  return findQuotation(tx, tenantId, id);
}

/** Names for history entries. A null author means the system. */
export async function authors(tenantId: string, ids: (string | null)[]) {
  const members = await db().tenantMembership.findMany({
    where: { tenantId, id: { in: ids.filter((id): id is string => !!id) } },
    select: { id: true, user: { select: { fullName: true } } },
  });
  return new Map(members.map((member) => [member.id, member.user.fullName]));
}

export async function getQuotation(
  { id: tenantId }: TenantContext,
  id: string,
): Promise<DocumentDetail<QuotationStatus>> {
  await expireDue(tenantId);
  const row = await findQuotation(db(), tenantId, id);
  const names = await authors(
    tenantId,
    row.history.map((entry) => entry.changedById),
  );

  const open = ["DRAFT", "SENT", "ACCEPTED"].includes(row.status);
  const span = { start: row.startAt.getTime(), end: row.endAt.getTime() };
  const stock = open
    ? await loadStock(
        db(),
        // Its own booking's reservation is for this same requirement.
        { tenantId, branchId: row.branchId, span, excludeBookingId: row.bookingId ?? undefined },
        await db().equipment.findMany({
          where: { tenantId, id: { in: row.items.map((item) => item.equipmentId) } },
        }),
      )
    : null;

  return {
    ...toSummary(row),
    ...amounts(row),
    customerCode: row.customer.code,
    customerPhone: row.customer.phone,
    customerEmail: row.customer.email,
    items: row.items.map((item) => {
      const loaded = stock?.get(item.equipmentId);
      return toLine(item, loaded ? availability(span, loaded).available : null);
    }),
    charges: charges(row.charges),
    taxName: row.taxName,
    notes: row.notes,
    terms: row.terms,
    createdBy: row.createdBy.user.fullName,
    booking: row.booking,
    quotation: null,
    order: row.order,
    history: row.history.map((entry) => ({
      to: entry.toStatus,
      by: entry.changedById ? (names.get(entry.changedById) ?? null) : null,
      at: entry.createdAt.toISOString(),
    })),
  };
}

export async function listQuotations(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, status, branchId, from, to, sort }: QuotationListQuery,
): Promise<DocumentPage<QuotationStatus>> {
  await expireDue(tenantId);
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const where: Prisma.QuotationWhereInput = {
    tenantId,
    status,
    branchId,
    quotationDate: {
      gte: from ? new Date(from) : undefined,
      lte: to ? new Date(to) : undefined,
    },
    OR: text ? [{ number: text }, { customer: { name: text } }] : undefined,
  };
  const orderBy = {
    newest: [{ createdAt: "desc" }, { id: "desc" }],
    date: [{ quotationDate: "desc" }, { id: "desc" }],
    amount: [{ grandTotal: "desc" }, { id: "desc" }],
  } satisfies Record<QuotationListQuery["sort"], Prisma.QuotationOrderByWithRelationInput[]>;
  const [rows, total] = await Promise.all([
    db().quotation.findMany({
      where,
      include,
      orderBy: orderBy[sort],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().quotation.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

/** Validates the request against the company's records and prices it. */
async function prepare(
  tx: Transaction,
  context: TenantContext,
  data: QuotationData,
  bookingId: string | null,
  current?: Row,
) {
  const tenantId = context.id;
  await assertActive(tx, tenantId, data);

  const booked = new Set<string>();
  if (bookingId) {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, tenantId },
      include: { items: true, order: true },
    });
    if (!booking) throw HttpError.notFound("Booking not found");
    if (!bookingIsOpen(booking.status) || booking.order) {
      throw refused("bookingId", "This booking can no longer be quoted");
    }
    if (booking.customerId !== data.customerId || booking.branchId !== data.branchId) {
      throw refused("customerId", "The customer and branch must match the booking");
    }
    for (const item of booking.items) booked.add(item.equipmentId);
  }

  const equipment = await tx.equipment.findMany({
    where: { tenantId, id: { in: data.items.map((item) => item.equipmentId) } },
  });
  const found = data.items.map((line, index) => {
    const item = equipment.find((candidate) => candidate.id === line.equipmentId);
    const kept =
      booked.has(line.equipmentId) ||
      current?.items.some((old) => old.equipmentId === line.equipmentId);
    if (!item || (!item.isActive && !kept)) {
      throw refused(`items.${index}.equipmentId`, "This equipment is not available to quote");
    }
    return item;
  });

  const settings = await readSettings(tx, tenantId);
  const standard = current?.terms ?? settings.quotationTerms;
  const terms = data.terms ?? standard;
  if (terms !== standard && !context.permissions.includes(Permission.QUOTATION_APPROVE)) {
    throw HttpError.forbidden("You cannot change the terms of a quotation");
  }
  const { lines, columns } = priced({ ...data, taxRate: settings.taxRate }, settings.taxName);

  return {
    columns: {
      ...columns,
      branchId: data.branchId,
      customerId: data.customerId,
      quotationDate: new Date(data.quotationDate),
      validUntil: new Date(data.validUntil),
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      notes: data.notes === undefined ? (current?.notes ?? null) : data.notes || null,
      terms: terms || null,
    },
    items: data.items.map((line, index) => ({
      tenantId,
      equipmentId: line.equipmentId,
      position: index + 1,
      name: found[index]!.name,
      code: found[index]!.code,
      description: found[index]!.description,
      quantity: line.quantity,
      rate: line.rate,
      ratePeriod: line.ratePeriod,
      rateUnits: lines[index]!.units,
      gross: lines[index]!.gross,
      discount: lines[index]!.discount,
      amount: lines[index]!.amount,
    })),
  };
}

export async function createQuotation(context: TenantContext, data: QuotationData) {
  const tenantId = context.id;
  const id = await locking(async (tx) => {
    const bookingId = data.bookingId ?? null;
    const { columns, items } = await prepare(tx, context, data, bookingId);
    // The increment locks the company row until commit, so numbers cannot be shared.
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: { quotationNumberNext: { increment: 1 } },
    });
    const row = await tx.quotation.create({
      data: {
        ...columns,
        tenantId,
        bookingId,
        number: `QT-${String(tenant.quotationNumberNext - 1).padStart(4, "0")}`,
        createdById: context.membershipId,
      },
    });
    await tx.quotationItem.createMany({
      data: items.map((item) => ({ ...item, quotationId: row.id })),
    });
    await tx.quotationStatusHistory.create({
      data: { tenantId, quotationId: row.id, toStatus: "DRAFT", changedById: context.membershipId },
    });
    return row.id;
  });
  return getQuotation(context, id);
}

export async function updateQuotation(context: TenantContext, id: string, data: QuotationData) {
  const tenantId = context.id;
  await locking(async (tx) => {
    const current = await lockQuotation(tx, tenantId, id);
    if (current.status !== "DRAFT") {
      throw HttpError.conflict("Only a draft quotation can be edited");
    }
    const { columns, items } = await prepare(tx, context, data, current.bookingId, current);
    await tx.quotation.update({ where: { tenantId_id: { tenantId, id } }, data: columns });
    await tx.quotationItem.deleteMany({ where: { tenantId, quotationId: id } });
    await tx.quotationItem.createMany({
      data: items.map((item) => ({ ...item, quotationId: id })),
    });
  });
  return getQuotation(context, id);
}

export type QuotationAction = "send" | "accept" | "reject";

const actions: Record<QuotationAction, { from: QuotationStatus[]; to: QuotationStatus }> = {
  send: { from: ["DRAFT"], to: "SENT" },
  accept: { from: ["SENT"], to: "ACCEPTED" },
  reject: { from: ["SENT", "ACCEPTED"], to: "REJECTED" },
};

export async function setQuotationStatus(
  tx: Transaction,
  context: TenantContext,
  id: string,
  status: QuotationStatus,
) {
  const tenantId = context.id;
  await tx.quotation.update({ where: { tenantId_id: { tenantId, id } }, data: { status } });
  await tx.quotationStatusHistory.create({
    data: { tenantId, quotationId: id, toStatus: status, changedById: context.membershipId },
  });
}

export async function changeQuotationStatus(
  context: TenantContext,
  id: string,
  action: QuotationAction,
) {
  await expireDue(context.id);
  await locking(async (tx) => {
    const row = await lockQuotation(tx, context.id, id);
    const { from, to } = actions[action];
    if (!from.includes(row.status)) {
      throw HttpError.conflict(
        `A ${row.status.toLowerCase()} quotation cannot be changed this way`,
      );
    }
    if (action === "send" && row.validUntil < today()) {
      throw refused("validUntil", "The validity date has passed. Edit the quotation first.");
    }
    await setQuotationStatus(tx, context, id, to);
  });
  return getQuotation(context, id);
}
