import { z } from "zod";
import type { BOOKING_STATUSES } from "./booking";
import { paginationQuerySchema } from "./common";
import { optionalText } from "./fields";
import { RATE_PERIODS } from "./inventory";

export const QUOTATION_STATUSES = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "CONVERTED",
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

/** Dispatch and return statuses are set by those modules, never by hand. */
export const ORDER_STATUSES = [
  "CONFIRMED",
  "READY_FOR_DISPATCH",
  "PARTIALLY_DISPATCHED",
  "DISPATCHED",
  "PARTIALLY_RETURNED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const bookingIsOpen = (status: (typeof BOOKING_STATUSES)[number]) =>
  status === "DRAFT" || status === "PENDING" || status === "CONFIRMED";

/** A non-negative amount with at most two decimals, as typed. Empty means zero. */
const money = z
  .string()
  .trim()
  .regex(/^(\d{1,9}(\.\d{1,2})?)?$/, "Enter an amount such as 1500 or 1500.50")
  .transform((value) => value || "0");

const date = z.iso.date("Enter a date");
const instant = (message: string) => z.iso.datetime({ offset: true, error: message });

export const quotationSchema = z
  .object({
    /** Set when the quotation is made from a booking. It cannot be changed later. */
    bookingId: z.uuid().optional(),
    customerId: z.uuid("Select a customer"),
    branchId: z.uuid("Select a branch"),
    quotationDate: date,
    validUntil: date,
    startAt: instant("Enter the start date and time"),
    endAt: instant("Enter the return date and time"),
    items: z
      .array(
        z.object({
          equipmentId: z.uuid("Select equipment"),
          quantity: z.number().int("Use a whole number").min(1, "Enter at least 1").max(10_000),
          rate: money,
          ratePeriod: z.enum(RATE_PERIODS),
          discount: money,
        }),
      )
      .min(1, "Add at least one item")
      .max(100)
      .refine(
        (items) => new Set(items.map((item) => item.equipmentId)).size === items.length,
        "List each equipment once",
      ),
    charges: z
      .array(
        z.object({
          label: z.string().trim().min(1, "Name the charge").max(80),
          amount: money,
        }),
      )
      .max(10),
    discount: money,
    securityDeposit: money,
    notes: optionalText(2000),
    /** Left out, the company's default terms apply. */
    terms: optionalText(5000),
  })
  .refine((value) => new Date(value.endAt) > new Date(value.startAt), {
    path: ["endAt"],
    message: "The return must be after the start",
  })
  .refine((value) => value.validUntil >= value.quotationDate, {
    path: ["validUntil"],
    message: "Cannot be before the quotation date",
  });

export const createOrderSchema = z.object({
  bookingId: z.uuid("Select a booking"),
  securityDeposit: money.optional(),
});

const listShape = {
  ...paginationQuerySchema.shape,
  search: z.string().trim().max(120).optional(),
  branchId: z.uuid().optional(),
  /** Quotation date, or the rental period for orders. */
  from: date.optional(),
  to: date.optional(),
  sort: z.enum(["newest", "date", "amount"]).default("newest"),
};
export const quotationListQuerySchema = z.object({
  ...listShape,
  status: z.enum(QUOTATION_STATUSES).optional(),
});
export const orderListQuerySchema = z.object({
  ...listShape,
  status: z.enum(ORDER_STATUSES).optional(),
});

export const documentSettingsSchema = z.object({
  taxName: z.string().trim().min(1, "Name the tax").max(30),
  taxRate: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter a percentage from 0 to 99.99"),
  taxRegistrationNumber: z.string().trim().max(60),
  quotationValidityDays: z
    .string()
    .trim()
    .regex(/^[1-9]\d{0,2}$/, "Enter a number of days from 1 to 999"),
  quotationTerms: z.string().trim().max(5000),
  rentalTerms: z.string().trim().max(5000),
  /** A small PNG or JPEG as a data URL, or empty to remove it. */
  logo: z
    .string()
    .max(90_000, "Use an image of 60 KB or less")
    .regex(/^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$/, "Use a PNG or JPEG image"),
});

export type QuotationData = z.output<typeof quotationSchema>;
export type CreateOrderData = z.output<typeof createOrderSchema>;
export type QuotationListQuery = z.output<typeof quotationListQuerySchema>;
export type OrderListQuery = z.output<typeof orderListQuerySchema>;
export type DocumentSettingsData = z.output<typeof documentSettingsSchema>;
