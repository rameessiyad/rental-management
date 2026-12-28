import {
  rateUnits,
  type AvailabilityItem,
  type AvailabilityQuery,
  type CalendarData,
  type CalendarQuery,
} from "@rental/shared";
import { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { availability, type Span, type Stock } from "./availability.engine";
import type { TenantContext } from "./context.service";

/** Bookings that hold stock: confirmed ones, and pending ones whose hold has not lapsed. */
export const holdsStock = (now = new Date()): Prisma.BookingWhereInput => ({
  OR: [{ status: "CONFIRMED" }, { status: "PENDING", holdExpiresAt: { gt: now } }],
});

export interface LoadedStock extends Stock {
  units: { id: string; assetNumber: string; serialNumber: string | null }[];
}

interface Scope {
  tenantId: string;
  branchId: string;
  span: Span;
  /** A booking being edited or confirmed does not compete with itself. */
  excludeBookingId?: string;
}

/**
 * Current stock at a branch and what bookings have committed during `span`. Maintenance,
 * damaged, lost, retired and rented-out stock is left out of the usable figure; open
 * maintenance has no end date, so it counts against every period.
 */
export async function loadStock(
  tx: Transaction,
  { tenantId, branchId, span, excludeBookingId }: Scope,
  equipment: { id: string; trackingType: "SERIALIZED" | "BULK" }[],
) {
  const ids = equipment.map((item) => item.id);
  const stock = await tx.branchStock.findMany({
    where: { tenantId, branchId, equipmentId: { in: ids } },
  });
  const units = await tx.equipmentUnit.findMany({
    // Bookings do not change a unit's status, so RENTED here means out of the building.
    where: {
      tenantId,
      branchId,
      equipmentId: { in: ids },
      status: { in: ["AVAILABLE", "RESERVED"] },
    },
    orderBy: { assetNumber: "asc" },
  });
  const lines = await tx.bookingItem.findMany({
    where: {
      tenantId,
      equipmentId: { in: ids },
      booking: {
        branchId,
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
        startAt: { lt: new Date(span.end) },
        endAt: { gt: new Date(span.start) },
        ...holdsStock(),
      },
    },
    select: {
      equipmentId: true,
      quantity: true,
      allocations: { select: { unitId: true } },
      booking: { select: { startAt: true, endAt: true } },
    },
  });

  return new Map<string, LoadedStock>(
    equipment.map(({ id, trackingType }) => {
      const row = stock.find((candidate) => candidate.equipmentId === id);
      const own = units.filter((unit) => unit.equipmentId === id);
      return [
        id,
        {
          // When dispatch arrives, stock sent out against a booking must not also be counted
          // here as rented, or it would be subtracted twice.
          quantity: row ? row.quantity - row.maintenanceQuantity - row.rentedQuantity : 0,
          unitIds: trackingType === "SERIALIZED" ? own.map((unit) => unit.id) : null,
          units: own.map(({ id: unitId, assetNumber, serialNumber }) => ({
            id: unitId,
            assetNumber,
            serialNumber,
          })),
          demands: lines
            .filter((line) => line.equipmentId === id)
            .map((line) => ({
              start: line.booking.startAt.getTime(),
              end: line.booking.endAt.getTime(),
              quantity: line.quantity,
              unitIds: line.allocations.map((allocation) => allocation.unitId),
            })),
        },
      ];
    }),
  );
}

export async function requireBranch(tx: Transaction, tenantId: string, id: string) {
  const branch = await tx.branch.findFirst({ where: { id, tenantId } });
  if (!branch) throw HttpError.notFound("Branch not found");
  return branch;
}

export async function searchAvailability(
  { id: tenantId }: TenantContext,
  { branchId, startAt, endAt, excludeBookingId }: AvailabilityQuery,
): Promise<AvailabilityItem[]> {
  await requireBranch(db(), tenantId, branchId);
  const start = new Date(startAt);
  const end = new Date(endAt);
  const span = { start: start.getTime(), end: end.getTime() };
  const equipment = await db().equipment.findMany({
    where: { tenantId, isActive: true },
    include: { category: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  const stock = await loadStock(db(), { tenantId, branchId, span, excludeBookingId }, equipment);

  return equipment.map((item) => {
    const loaded = stock.get(item.id)!;
    const { capacity, available, freeUnitIds } = availability(span, loaded);
    const unitAmount =
      item.rentalRate && item.ratePeriod
        ? item.rentalRate.mul(rateUnits(start, end, item.ratePeriod))
        : new Prisma.Decimal(0);
    return {
      equipmentId: item.id,
      name: item.name,
      code: item.code,
      categoryName: item.category.name,
      trackingType: item.trackingType,
      capacity,
      available,
      rate: item.rentalRate?.toString() ?? null,
      ratePeriod: item.ratePeriod,
      unitAmount: unitAmount.toString(),
      units: loaded.units.filter((unit) => freeUnitIds.includes(unit.id)),
    };
  });
}

const HOUR = 60 * 60 * 1000;

export async function calendar(
  { id: tenantId }: TenantContext,
  { branchId, equipmentId, from, to, step }: CalendarQuery,
): Promise<CalendarData> {
  await requireBranch(db(), tenantId, branchId);
  const equipment = await db().equipment.findFirst({ where: { id: equipmentId, tenantId } });
  if (!equipment) throw HttpError.notFound("Equipment not found");

  const span = { start: new Date(from).getTime(), end: new Date(to).getTime() };
  const size = step === "hour" ? HOUR : 24 * HOUR;
  const count = Math.ceil((span.end - span.start) / size);
  if (count < 1 || count > 100) {
    throw HttpError.conflict("Choose a shorter date range");
  }
  const stock = (await loadStock(db(), { tenantId, branchId, span }, [equipment])).get(
    equipmentId,
  )!;

  const lines = await db().bookingItem.findMany({
    where: {
      tenantId,
      equipmentId,
      booking: {
        branchId,
        startAt: { lt: new Date(span.end) },
        endAt: { gt: new Date(span.start) },
        ...holdsStock(),
      },
    },
    include: { booking: { include: { customer: { select: { name: true } } } } },
    orderBy: { booking: { startAt: "asc" } },
  });
  const records = await db().maintenance.findMany({
    where: {
      tenantId,
      equipmentId,
      branchId,
      status: { not: "CANCELLED" },
      reportedDate: { lt: new Date(span.end) },
      OR: [{ completionDate: null }, { completionDate: { gte: new Date(span.start) } }],
    },
    orderBy: { reportedDate: "asc" },
  });

  return {
    equipment: { id: equipment.id, name: equipment.name, code: equipment.code },
    periods: Array.from({ length: count }, (_, index) => {
      const period = {
        start: span.start + index * size,
        end: Math.min(span.start + (index + 1) * size, span.end),
      };
      const { capacity, available } = availability(period, stock);
      return {
        startAt: new Date(period.start).toISOString(),
        endAt: new Date(period.end).toISOString(),
        capacity,
        available,
      };
    }),
    bookings: lines.map(({ booking, quantity }) => ({
      id: booking.id,
      number: booking.number,
      customerName: booking.customer.name,
      status: booking.status,
      startAt: booking.startAt.toISOString(),
      endAt: booking.endAt.toISOString(),
      quantity,
    })),
    maintenance: records.map((record) => ({
      id: record.id,
      from: (record.startDate ?? record.reportedDate).toISOString().slice(0, 10),
      to: record.completionDate?.toISOString().slice(0, 10) ?? null,
      quantity: record.quantity,
    })),
  };
}
