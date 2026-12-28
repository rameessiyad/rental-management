import {
  rateUnits,
  type BookingData,
  type BookingDetail,
  type BookingListQuery,
  type BookingPage,
  type BookingStatus,
  type BookingSummary,
  type CreateBookingData,
} from "@rental/shared";
import { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { availability, type Span } from "./availability.engine";
import { loadStock, requireBranch } from "./availability.service";
import type { TenantContext } from "./context.service";
import { lockEquipment, refused } from "./inventory-shared";

// Every query here filters by `tenantId` from the authenticated session.

/**
 * READ COMMITTED on purpose: after waiting for a lock, the next statement sees what the other
 * transaction committed, so the second of two competing confirmations counts the first.
 */
export const locking = <T>(work: (tx: Transaction) => Promise<T>) =>
  db().$transaction(work, { isolationLevel: "ReadCommitted" });

const include = {
  customer: true,
  branch: { select: { name: true } },
  order: { select: { id: true, number: true } },
  items: {
    orderBy: { id: "asc" },
    include: {
      equipment: { include: { category: { select: { name: true } } } },
      allocations: { include: { unit: true }, orderBy: { unit: { assetNumber: "asc" } } },
    },
  },
} satisfies Prisma.BookingInclude;

type Row = Prisma.BookingGetPayload<{ include: typeof include }>;

const spanOf = (booking: { startAt: Date; endAt: Date }): Span => ({
  start: booking.startAt.getTime(),
  end: booking.endAt.getTime(),
});

/** Whether this booking is holding stock right now. */
const isHolding = (booking: { status: BookingStatus; holdExpiresAt: Date | null }) =>
  booking.status === "CONFIRMED" ||
  (booking.status === "PENDING" && !!booking.holdExpiresAt && booking.holdExpiresAt > new Date());

const toSummary = (row: Row): BookingSummary => ({
  id: row.id,
  number: row.number,
  status: row.status,
  customerId: row.customerId,
  customerName: row.customer.name,
  customerPhone: row.customer.phone,
  branchId: row.branchId,
  branchName: row.branch.name,
  startAt: row.startAt.toISOString(),
  endAt: row.endAt.toISOString(),
  totalItems: row.items.reduce((sum, item) => sum + item.quantity, 0),
  totalAmount: row.totalAmount.toString(),
  holdExpiresAt: row.holdExpiresAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

/** Another company's booking is indistinguishable from one that does not exist. */
export async function findBooking(tx: Transaction, tenantId: string, id: string) {
  const booking = await tx.booking.findFirst({ where: { id, tenantId }, include });
  if (!booking) throw HttpError.notFound("Booking not found");
  return booking;
}

/** Locks the booking, so two changes to it happen one after the other. */
export async function lockBooking(tx: Transaction, tenantId: string, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "bookings"
    WHERE "tenant_id" = ${tenantId}::uuid AND "id" = ${id}::uuid FOR UPDATE`;
  return findBooking(tx, tenantId, id);
}

export async function getBooking(context: TenantContext, id: string): Promise<BookingDetail> {
  const tenantId = context.id;
  const [row, history] = await Promise.all([
    findBooking(db(), tenantId, id),
    db().bookingStatusHistory.findMany({
      where: { tenantId, bookingId: id },
      include: { changedBy: { select: { user: { select: { fullName: true } } } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  const creator = await db().tenantMembership.findFirst({
    where: { id: row.createdById, tenantId },
    select: { user: { select: { fullName: true } } },
  });
  // Stock is only a live question while the booking can still go ahead.
  const open = row.status !== "CANCELLED" && row.status !== "COMPLETED";
  const stock = open
    ? await loadStock(
        db(),
        { tenantId, branchId: row.branchId, span: spanOf(row), excludeBookingId: id },
        row.items.map((item) => item.equipment),
      )
    : null;

  return {
    ...toSummary(row),
    customerCode: row.customer.code,
    customerEmail: row.customer.email,
    notes: row.notes,
    internalRemarks: row.internalRemarks,
    createdBy: creator?.user.fullName ?? "",
    order: row.order,
    items: row.items.map((item) => {
      const loaded = stock?.get(item.equipmentId);
      const free = loaded ? availability(spanOf(row), loaded) : null;
      return {
        equipmentId: item.equipmentId,
        name: item.equipment.name,
        code: item.equipment.code,
        categoryName: item.equipment.category.name,
        trackingType: item.equipment.trackingType,
        quantity: item.quantity,
        rate: item.rate?.toString() ?? null,
        ratePeriod: item.ratePeriod,
        amount: item.amount.toString(),
        units: item.allocations.map(({ unit, chosen }) => ({
          id: unit.id,
          assetNumber: unit.assetNumber,
          serialNumber: unit.serialNumber,
          chosen,
        })),
        available: free?.available ?? null,
        shortage:
          !!free &&
          (item.quantity > free.available ||
            (item.equipment.trackingType === "SERIALIZED" &&
              item.allocations.some(({ unitId }) => !free.freeUnitIds.includes(unitId)))),
      };
    }),
    history: history.map((entry) => ({
      from: entry.fromStatus,
      to: entry.toStatus,
      by: entry.changedBy.user.fullName,
      at: entry.createdAt.toISOString(),
    })),
  };
}

export async function listBookings(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, status, branchId, from, to, sort }: BookingListQuery,
): Promise<BookingPage> {
  const text = search ? ({ contains: search, mode: "insensitive" } as const) : null;
  const digits = search && /^[\d\s()+.-]{3,}$/.test(search) ? search.replace(/\D/g, "") : "";
  const where: Prisma.BookingWhereInput = {
    tenantId,
    status,
    branchId,
    startAt: to ? { lt: new Date(to) } : undefined,
    endAt: from ? { gt: new Date(from) } : undefined,
    OR: text
      ? [
          { number: text },
          { customer: { name: text } },
          { customer: { email: text } },
          { customer: { phone: text } },
          ...(digits ? [{ customer: { phoneDigits: { contains: digits } } }] : []),
        ]
      : undefined,
  };
  const orderBy = {
    newest: [{ createdAt: "desc" }, { id: "desc" }],
    start: [{ startAt: "asc" }, { id: "asc" }],
    amount: [{ totalAmount: "desc" }, { id: "desc" }],
  } satisfies Record<BookingListQuery["sort"], Prisma.BookingOrderByWithRelationInput[]>;

  const [rows, total] = await Promise.all([
    db().booking.findMany({
      where,
      include,
      orderBy: orderBy[sort],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().booking.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

interface Line {
  equipmentId: string;
  quantity: number;
  chosen: string[];
  /** Units assigned earlier, kept where they are still free. */
  previous: string[];
}

interface Period {
  id?: string;
  branchId: string;
  startAt: Date;
  endAt: Date;
}

/**
 * The availability check that everything holding stock must pass, and the units it sets aside.
 * The caller must already hold the equipment locks. Any line that does not fit fails them all.
 */
async function reserve(tx: Transaction, tenantId: string, booking: Period, lines: Line[]) {
  const equipment = await tx.equipment.findMany({
    where: { tenantId, id: { in: lines.map((line) => line.equipmentId) } },
  });
  const span = spanOf(booking);
  const stock = await loadStock(
    tx,
    { tenantId, branchId: booking.branchId, span, excludeBookingId: booking.id },
    equipment,
  );
  const problems: { path: string; message: string }[] = [];

  const units = lines.map((line, index) => {
    const item = equipment.find((candidate) => candidate.id === line.equipmentId)!;
    const loaded = stock.get(line.equipmentId)!;
    const { available, freeUnitIds } = availability(span, loaded);
    if (line.quantity > available) {
      problems.push({
        path: `body.items.${index}.quantity`,
        message: `Only ${available} of ${item.name} available for this period`,
      });
      return [];
    }
    if (item.trackingType === "BULK") return [];

    const free = new Set(freeUnitIds);
    if (line.chosen.some((id) => !free.has(id))) {
      problems.push({
        path: `body.items.${index}.unitIds`,
        message: `A selected unit of ${item.name} is not free for this period`,
      });
      return [];
    }
    const picked = new Set(line.chosen);
    for (const id of [...line.previous, ...freeUnitIds]) {
      if (picked.size >= line.quantity) break;
      if (free.has(id)) picked.add(id);
    }
    return [...picked].map((unitId) => ({ unitId, chosen: line.chosen.includes(unitId) }));
  });

  if (problems.length > 0) {
    throw HttpError.conflict(problems.map((problem) => problem.message).join(". "), problems);
  }
  return units;
}

export async function assertActive(
  tx: Transaction,
  tenantId: string,
  { customerId, branchId }: { customerId: string; branchId: string },
) {
  const customer = await tx.customer.findFirst({ where: { id: customerId, tenantId } });
  if (!customer) throw HttpError.notFound("Customer not found");
  if (!customer.isActive) throw refused("customerId", "This customer is inactive");
  const branch = await requireBranch(tx, tenantId, branchId);
  if (!branch.isActive) throw refused("branchId", "This branch is inactive");
}

/**
 * Writes the lines of a draft-level booking: prices them and stores the units a person picked.
 * Nothing is reserved here.
 */
async function writeLines(
  tx: Transaction,
  tenantId: string,
  bookingId: string,
  data: BookingData,
  current?: Row,
) {
  const equipment = await tx.equipment.findMany({
    where: { tenantId, id: { in: data.items.map((item) => item.equipmentId) } },
  });
  const start = new Date(data.startAt);
  const end = new Date(data.endAt);
  let total = new Prisma.Decimal(0);

  const rows: Prisma.BookingItemCreateManyInput[] = [];
  const picked = new Map<string, string[]>();

  await tx.bookingItem.deleteMany({ where: { tenantId, bookingId } });
  for (const [index, line] of data.items.entries()) {
    const item = equipment.find((candidate) => candidate.id === line.equipmentId);
    const before = current?.items.find((old) => old.equipmentId === line.equipmentId);
    if (!item || (!item.isActive && !before)) {
      throw refused(`items.${index}.equipmentId`, "This equipment is not available to book");
    }
    // A confirmed booking keeps the price it was agreed at.
    const agreed = current?.status === "CONFIRMED" && before;
    const rate = agreed ? before.rate : item.rentalRate;
    const ratePeriod = agreed ? before.ratePeriod : item.ratePeriod;
    const amount =
      rate && ratePeriod
        ? rate.mul(rateUnits(start, end, ratePeriod)).mul(line.quantity)
        : new Prisma.Decimal(0);
    total = total.add(amount);

    const unitIds = [...new Set(line.unitIds ?? [])];
    if (unitIds.length > 0) {
      const found = await tx.equipmentUnit.count({
        where: { tenantId, equipmentId: item.id, branchId: data.branchId, id: { in: unitIds } },
      });
      if (found !== unitIds.length) {
        throw refused(`items.${index}.unitIds`, "Select units of this equipment at this branch");
      }
    }
    rows.push({
      tenantId,
      bookingId,
      equipmentId: item.id,
      quantity: line.quantity,
      rate,
      ratePeriod,
      amount,
    });
    picked.set(item.id, unitIds);
  }
  const created = await tx.bookingItem.createManyAndReturn({
    data: rows,
    select: { id: true, equipmentId: true },
  });
  const allocations = created.flatMap(({ id, equipmentId }) =>
    picked
      .get(equipmentId)!
      .map((unitId) => ({ tenantId, bookingItemId: id, equipmentId, unitId, chosen: true })),
  );
  if (allocations.length) await tx.bookingAllocation.createMany({ data: allocations });
  await tx.booking.update({
    where: { tenantId_id: { tenantId, id: bookingId } },
    data: { totalAmount: total },
  });
}

/** Checks the whole booking against stock and replaces its allocations. */
export async function allocate(
  tx: Transaction,
  tenantId: string,
  booking: Row,
  previous: Row = booking,
) {
  const lines = booking.items.map((item) => ({
    equipmentId: item.equipmentId,
    quantity: item.quantity,
    chosen: item.allocations.filter((entry) => entry.chosen).map((entry) => entry.unitId),
    previous:
      previous.items
        .find((old) => old.equipmentId === item.equipmentId)
        ?.allocations.map((entry) => entry.unitId) ?? [],
  }));
  const units = await reserve(tx, tenantId, booking, lines);
  for (const [index, item] of booking.items.entries()) {
    if (item.equipment.trackingType !== "SERIALIZED") continue;
    await tx.bookingAllocation.deleteMany({ where: { tenantId, bookingItemId: item.id } });
    await tx.bookingAllocation.createMany({
      data: units[index]!.map((unit) => ({
        ...unit,
        tenantId,
        bookingItemId: item.id,
        equipmentId: item.equipmentId,
      })),
    });
  }
}

export type BookingAction = "hold" | "confirm" | "cancel" | "complete";

/** The only ways a status changes. */
const actions: Record<BookingAction, { from: BookingStatus[]; to: BookingStatus }> = {
  hold: { from: ["DRAFT", "PENDING"], to: "PENDING" },
  confirm: { from: ["DRAFT", "PENDING"], to: "CONFIRMED" },
  cancel: { from: ["DRAFT", "PENDING", "CONFIRMED"], to: "CANCELLED" },
  complete: { from: ["CONFIRMED"], to: "COMPLETED" },
};

/** Applies an action to a booking the caller has locked, together with its equipment. */
export async function applyAction(
  tx: Transaction,
  context: TenantContext,
  booking: Row,
  action: BookingAction,
) {
  const tenantId = context.id;
  const { from, to } = actions[action];
  if (!from.includes(booking.status)) {
    throw HttpError.conflict(
      `A ${booking.status.toLowerCase()} booking cannot be changed this way`,
    );
  }
  let holdExpiresAt: Date | null = null;
  if (action === "hold" || action === "confirm") {
    if (booking.endAt <= new Date()) throw refused("endAt", "This rental period is already over");
    await assertActive(tx, tenantId, booking);
    const retired = booking.items.find((item) => !item.equipment.isActive);
    if (retired) throw HttpError.conflict(`${retired.equipment.name} is inactive`);
    await allocate(tx, tenantId, booking);
    if (action === "hold") {
      const { bookingHoldHours } = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
      holdExpiresAt = bookingHoldHours
        ? new Date(Date.now() + bookingHoldHours * 60 * 60 * 1000)
        : null;
    }
  }
  if (action === "complete" && booking.startAt > new Date()) {
    throw HttpError.conflict("This rental has not started yet. Cancel it instead.");
  }
  await tx.booking.update({
    where: { tenantId_id: { tenantId, id: booking.id } },
    data: { status: to, holdExpiresAt },
  });
  await tx.bookingStatusHistory.create({
    data: {
      tenantId,
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: to,
      changedById: context.membershipId,
    },
  });
}

/** Once ordered, the booking is the order's reservation and only the order changes it. */
function assertNotOrdered(booking: Row) {
  if (booking.order) {
    throw HttpError.conflict(
      `This booking belongs to rental order ${booking.order.number} and is managed there`,
    );
  }
}

export async function changeStatus(context: TenantContext, id: string, action: BookingAction) {
  await locking(async (tx) => {
    const booking = await lockBooking(tx, context.id, id);
    assertNotOrdered(booking);
    await lockEquipment(
      tx,
      context.id,
      booking.items.map((item) => item.equipmentId),
    );
    await applyAction(tx, context, booking, action);
  });
  return getBooking(context, id);
}

export async function insertBooking(
  tx: Transaction,
  context: TenantContext,
  data: CreateBookingData,
) {
  const tenantId = context.id;
  await lockEquipment(
    tx,
    tenantId,
    data.items.map((item) => item.equipmentId),
  );
  await assertActive(tx, tenantId, data);
  // The increment locks the company row until commit, so numbers cannot be shared.
  const tenant = await tx.tenant.update({
    where: { id: tenantId },
    data: { bookingNumberNext: { increment: 1 } },
  });
  const booking = await tx.booking.create({
    data: {
      tenantId,
      branchId: data.branchId,
      customerId: data.customerId,
      number: `BK-${String(tenant.bookingNumberNext - 1).padStart(4, "0")}`,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      notes: data.notes || null,
      internalRemarks: data.internalRemarks || null,
      totalAmount: 0,
      createdById: context.membershipId,
    },
  });
  await writeLines(tx, tenantId, booking.id, data);
  await tx.bookingStatusHistory.create({
    data: {
      tenantId,
      bookingId: booking.id,
      toStatus: "DRAFT",
      changedById: context.membershipId,
    },
  });
  if (data.intent !== "DRAFT") {
    const action = data.intent === "HOLD" ? "hold" : "confirm";
    await applyAction(tx, context, await findBooking(tx, tenantId, booking.id), action);
  }
  return booking.id;
}

export async function createBooking(context: TenantContext, data: CreateBookingData) {
  const id = await locking((tx) => insertBooking(tx, context, data));
  return getBooking(context, id);
}

/** Rewrites an open booking the caller has locked. One that holds stock must still fit. */
export async function reviseBooking(
  tx: Transaction,
  tenantId: string,
  current: Row,
  data: BookingData,
) {
  const id = current.id;
  if (current.status === "CANCELLED" || current.status === "COMPLETED") {
    throw HttpError.conflict(`A ${current.status.toLowerCase()} booking cannot be edited`);
  }
  await lockEquipment(
    tx,
    tenantId,
    [...current.items, ...data.items].map((item) => item.equipmentId),
  );
  if (data.customerId !== current.customerId || data.branchId !== current.branchId) {
    await assertActive(tx, tenantId, data);
  }
  await tx.booking.update({
    where: { tenantId_id: { tenantId, id } },
    data: {
      branchId: data.branchId,
      customerId: data.customerId,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      notes: data.notes === undefined ? undefined : data.notes || null,
      internalRemarks:
        data.internalRemarks === undefined ? undefined : data.internalRemarks || null,
    },
  });
  await writeLines(tx, tenantId, id, data, current);
  // If it no longer fits, the caller's transaction fails and none of it is saved.
  if (isHolding(current)) {
    await allocate(tx, tenantId, await findBooking(tx, tenantId, id), current);
  }
}

export async function updateBooking(context: TenantContext, id: string, data: BookingData) {
  await locking(async (tx) => {
    const current = await lockBooking(tx, context.id, id);
    assertNotOrdered(current);
    await reviseBooking(tx, context.id, current, data);
  });
  return getBooking(context, id);
}
