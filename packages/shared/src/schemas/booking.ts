import { z } from "zod";
import { paginationQuerySchema } from "./common";
import { optionalText } from "./fields";
import type { RatePeriod } from "./inventory";

export const BOOKING_STATUSES = [
  "DRAFT",
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const HOUR = 60 * 60 * 1000;
const periodHours: Record<RatePeriod, number> = {
  HOURLY: 1,
  DAILY: 24,
  WEEKLY: 24 * 7,
  MONTHLY: 24 * 30,
};

/** How many rate periods a rental is charged for: each one started counts, at least one. */
export function rateUnits(start: Date, end: Date, period: RatePeriod) {
  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (periodHours[period] * HOUR)));
}

const instant = (message: string) => z.iso.datetime({ offset: true, error: message });

const itemSchema = z
  .object({
    equipmentId: z.uuid("Select equipment"),
    quantity: z.number().int("Use a whole number").min(1, "Enter at least 1").max(10_000),
    /** Specific serialized units. Any not named are assigned automatically. */
    unitIds: z.array(z.uuid()).max(200).optional(),
  })
  .refine((item) => (item.unitIds?.length ?? 0) <= item.quantity, {
    path: ["unitIds"],
    message: "More units are selected than the quantity",
  });

const bookingShape = {
  customerId: z.uuid("Select a customer"),
  branchId: z.uuid("Select a branch"),
  startAt: instant("Enter the start date and time"),
  endAt: instant("Enter the return date and time"),
  notes: optionalText(2000),
  internalRemarks: optionalText(2000),
  items: z
    .array(itemSchema)
    .min(1, "Add at least one item")
    .max(100)
    .refine(
      (items) => new Set(items.map((item) => item.equipmentId)).size === items.length,
      "List each equipment once",
    ),
};

const inOrder = {
  check: (value: { startAt: string; endAt: string }) =>
    new Date(value.endAt) > new Date(value.startAt),
  params: { path: ["endAt"], message: "The return must be after the start" },
};

/** `intent` says how far to take a new booking; anything past DRAFT is checked for stock. */
export const createBookingSchema = z
  .object({ ...bookingShape, intent: z.enum(["DRAFT", "HOLD", "CONFIRM"]) })
  .refine(inOrder.check, inOrder.params);

/** Editing never changes the status; that has its own endpoints. */
export const updateBookingSchema = z.object(bookingShape).refine(inOrder.check, inOrder.params);

export const bookingListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  branchId: z.uuid().optional(),
  /** Bookings whose rental period intersects [from, to). */
  from: instant("Invalid date").optional(),
  to: instant("Invalid date").optional(),
  sort: z.enum(["newest", "start", "amount"]).default("newest"),
});

export const availabilityQuerySchema = z
  .object({
    branchId: z.uuid(),
    startAt: instant("Enter the start date and time"),
    endAt: instant("Enter the return date and time"),
    excludeBookingId: z.uuid().optional(),
  })
  .refine(inOrder.check, inOrder.params);

export const calendarQuerySchema = z.object({
  branchId: z.uuid(),
  equipmentId: z.uuid(),
  from: instant("Invalid date"),
  to: instant("Invalid date"),
  step: z.enum(["day", "hour"]).default("day"),
});

export type BookingData = z.output<typeof updateBookingSchema>;
export type CreateBookingData = z.output<typeof createBookingSchema>;
export type BookingListQuery = z.output<typeof bookingListQuerySchema>;
export type AvailabilityQuery = z.output<typeof availabilityQuerySchema>;
export type CalendarQuery = z.output<typeof calendarQuerySchema>;
