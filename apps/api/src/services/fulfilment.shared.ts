import type { BookingUnit } from "@rental/shared";
import type { Transaction } from "../lib/prisma";
import { findBooking, lockBooking } from "./booking.service";
import type { TenantContext } from "./context.service";
import { HttpError } from "../lib/http-error";
import { lockEquipment } from "./inventory-shared";

// What dispatch and return share: locking an order, and keeping its status honest.

export const orderInclude = {
  items: { orderBy: { position: "asc" as const } },
  customer: { select: { name: true, phone: true } },
  branch: { select: { name: true } },
};

export async function findOrder(tx: Transaction, tenantId: string, id: string) {
  const order = await tx.rentalOrder.findFirst({
    where: { id, tenantId },
    include: orderInclude,
  });
  // Another company's order is indistinguishable from one that does not exist.
  if (!order) throw HttpError.notFound("Rental order not found");
  return order;
}

/**
 * Takes the same locks, in the same order, as every other change to the reservation: the
 * booking first, then its equipment. So two hand-overs cannot both count the same remainder.
 */
export async function lockOrder(tx: Transaction, tenantId: string, id: string) {
  const { bookingId } = await findOrder(tx, tenantId, id);
  const booking = await lockBooking(tx, tenantId, bookingId);
  await lockEquipment(
    tx,
    tenantId,
    booking.items.map((item) => item.equipmentId),
  );
  return { order: await findOrder(tx, tenantId, id), booking };
}

export type Order = Awaited<ReturnType<typeof findOrder>>;

export const unit = (row: {
  unitId: string;
  assetNumber: string;
  serialNumber: string | null;
}): BookingUnit => ({
  id: row.unitId,
  assetNumber: row.assetNumber,
  serialNumber: row.serialNumber,
});

async function setStatus(
  tx: Transaction,
  context: TenantContext,
  order: Order,
  status: Order["status"],
) {
  if (status === order.status) return;
  const tenantId = context.id;
  await tx.rentalOrder.update({
    where: { tenantId_id: { tenantId, id: order.id } },
    data: { status },
  });
  await tx.rentalOrderStatusHistory.create({
    data: { tenantId, orderId: order.id, toStatus: status, changedById: context.membershipId },
  });
}

/** Finishes an order and releases what is left of its reservation. */
export async function completeOrder(tx: Transaction, context: TenantContext, order: Order) {
  const tenantId = context.id;
  await setStatus(tx, context, order, "COMPLETED");
  const booking = await findBooking(tx, tenantId, order.bookingId);
  if (booking.status !== "CONFIRMED") return;
  await tx.booking.update({
    where: { tenantId_id: { tenantId, id: booking.id } },
    data: { status: "COMPLETED" },
  });
  await tx.bookingStatusHistory.create({
    data: {
      tenantId,
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: "COMPLETED",
      changedById: context.membershipId,
    },
  });
}

/** The status follows from the quantities. It is never chosen by the caller. */
export async function refreshStatus(tx: Transaction, context: TenantContext, orderId: string) {
  const order = await findOrder(tx, context.id, orderId);
  const sum = (key: "quantity" | "dispatchedQuantity" | "returnedQuantity" | "settledQuantity") =>
    order.items.reduce((total, item) => total + item[key], 0);
  const ordered = sum("quantity");
  const dispatched = sum("dispatchedQuantity");
  if (dispatched === 0) return;
  if (sum("settledQuantity") === ordered) return completeOrder(tx, context, order);
  await setStatus(
    tx,
    context,
    order,
    sum("returnedQuantity") > 0
      ? "PARTIALLY_RETURNED"
      : dispatched < ordered
        ? "PARTIALLY_DISPATCHED"
        : "DISPATCHED",
  );
}

export { setStatus };
