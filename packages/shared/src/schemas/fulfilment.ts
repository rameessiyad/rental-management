import { z } from "zod";
import { paginationQuerySchema } from "./common";
import { optionalText } from "./fields";

export const DISPATCH_STATUSES = ["DISPATCHED", "ACKNOWLEDGED"] as const;
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];
/** Received goods are unavailable until inspected. */
export const RETURN_STATUSES = ["RECEIVED", "INSPECTED"] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];
/** MISSING means not returned: it stays outstanding until recovered or written off. */
export const RETURN_CONDITIONS = [
  "GOOD",
  "DAMAGED",
  "MISSING_PARTS",
  "MAINTENANCE",
  "MISSING",
] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];
export const MISSING_RESOLUTIONS = ["OPEN", "RECOVERED", "WRITTEN_OFF"] as const;
export type MissingResolution = (typeof MISSING_RESOLUTIONS)[number];

const instant = z.iso.datetime({ offset: true, error: "Enter the date and time" });
const quantity = z.number().int("Use a whole number").min(1, "Enter at least 1").max(10_000);
const unitIds = z.array(z.uuid()).max(500).optional();
const name = (message: string) => z.string().trim().min(1, message).max(120);

const onceEach = (items: { equipmentId: string }[]) =>
  new Set(items.map((item) => item.equipmentId)).size === items.length;

export const dispatchSchema = z.object({
  orderId: z.uuid("Select a rental order"),
  dispatchedAt: instant,
  dispatchedBy: name("Say who is handing it over"),
  receivedBy: optionalText(120),
  notes: optionalText(2000),
  internalRemarks: optionalText(2000),
  deliveryInstructions: optionalText(2000),
  items: z
    .array(
      z.object({
        equipmentId: z.uuid(),
        quantity,
        /** Serialized equipment: exactly the units going out. */
        unitIds,
        condition: name("Describe the condition"),
        accessories: optionalText(500),
        remarks: optionalText(500),
        verified: z.literal(true, "Check this item off before dispatching"),
      }),
    )
    .min(1, "Select something to dispatch")
    .max(100)
    .refine(onceEach, "List each equipment once"),
});

export const acknowledgeSchema = z.object({ receivedBy: name("Enter who received it") });

export const returnSchema = z.object({
  orderId: z.uuid("Select a rental order"),
  returnedAt: instant,
  returnedBy: optionalText(120),
  notes: optionalText(2000),
  items: z
    .array(z.object({ equipmentId: z.uuid(), quantity, unitIds }))
    .min(1, "Select something to return")
    .max(100)
    .refine(onceEach, "List each equipment once"),
});

const cost = z
  .string()
  .trim()
  .regex(/^(\d{1,9}(\.\d{1,2})?)?$/, "Enter an amount such as 1500 or 1500.50")
  .optional();

export const inspectSchema = z.object({
  items: z
    .array(
      z.object({
        returnItemId: z.uuid(),
        results: z
          .array(
            z.object({
              condition: z.enum(RETURN_CONDITIONS),
              quantity,
              unitId: z.uuid().optional(),
              remarks: optionalText(1000),
              missingAccessories: optionalText(500),
              repairCost: cost,
              replacementCost: cost,
              potentialCharge: cost,
            }),
          )
          .min(1)
          .max(500),
      }),
    )
    .min(1)
    .max(100),
});

export const incidentSchema = z.object({
  repairCost: cost,
  replacementCost: cost,
  potentialCharge: cost,
  internalRemarks: optionalText(2000),
});

const listShape = {
  ...paginationQuerySchema.shape,
  search: z.string().trim().max(120).optional(),
  branchId: z.uuid().optional(),
  from: instant.optional(),
  to: instant.optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
};
export const dispatchListQuerySchema = z.object({
  ...listShape,
  status: z.enum(DISPATCH_STATUSES).optional(),
});
export const returnListQuerySchema = z.object({
  ...listShape,
  status: z.enum(RETURN_STATUSES).optional(),
});
export const incidentListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
});

export type DispatchData = z.output<typeof dispatchSchema>;
export type ReturnData = z.output<typeof returnSchema>;
export type InspectData = z.output<typeof inspectSchema>;
export type IncidentData = z.output<typeof incidentSchema>;
export type DispatchListQuery = z.output<typeof dispatchListQuerySchema>;
export type ReturnListQuery = z.output<typeof returnListQuerySchema>;
export type IncidentListQuery = z.output<typeof incidentListQuerySchema>;
