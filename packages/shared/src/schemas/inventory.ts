import { z } from "zod";
import { optionalText } from "./fields";

export const TRACKING_TYPES = ["SERIALIZED", "BULK"] as const;
export const RATE_PERIODS = ["HOURLY", "DAILY", "WEEKLY", "MONTHLY"] as const;
export const UNIT_STATUSES = [
  "AVAILABLE",
  "RESERVED",
  "RENTED",
  "MAINTENANCE",
  "DAMAGED",
  "LOST",
  "RETIRED",
] as const;
export const MOVEMENT_TYPES = [
  "INITIAL",
  "STOCK_IN",
  "STOCK_OUT",
  "CORRECTION",
  "DISPATCH",
  "RETURN",
  "WRITE_OFF",
] as const;
export const ADJUSTMENT_TYPES = ["STOCK_IN", "STOCK_OUT", "CORRECTION"] as const;
export const MAINTENANCE_TYPES = ["REPAIR", "SERVICE", "INSPECTION", "OTHER"] as const;
export const MAINTENANCE_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

export type TrackingType = (typeof TRACKING_TYPES)[number];
export type RatePeriod = (typeof RATE_PERIODS)[number];
export type UnitStatus = (typeof UNIT_STATUSES)[number];
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

/**
 * Status changes a person may make by hand. Everything else is owned by a workflow:
 * maintenance records now, booking and dispatch later.
 */
export const UNIT_TRANSITIONS: Record<UnitStatus, readonly UnitStatus[]> = {
  AVAILABLE: ["DAMAGED", "LOST", "RETIRED"],
  DAMAGED: ["AVAILABLE", "LOST", "RETIRED"],
  LOST: ["AVAILABLE", "RETIRED"],
  RETIRED: [],
  RESERVED: [],
  RENTED: [],
  MAINTENANCE: [],
};

const code = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Enter a code")
  .max(30, "Use at most 30 characters")
  .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, hyphens or underscores");

/** Money stays a string end to end, so it is never rounded through a float. */
const optionalMoney = z
  .string()
  .trim()
  .regex(/^$|^\d{1,10}(\.\d{1,2})?$/, "Enter an amount, such as 1500 or 99.50")
  .optional();

const optionalDate = z.union([z.literal(""), z.iso.date("Enter a valid date")]).optional();

const quantity = z.coerce
  .number("Enter a quantity")
  .int("Use a whole number")
  .min(0, "Cannot be negative")
  .max(1_000_000);

/** An emptied box must not read as zero: a correction would wipe the stock. */
const requiredQuantity = z.preprocess((value) => (value === "" ? undefined : value), quantity);

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Enter the category name").max(80),
  code,
  description: optionalText(500),
  parentId: z.union([z.literal(""), z.uuid()]).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = categorySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const unitSchema = z.object({
  assetNumber: z.string().trim().toUpperCase().min(1, "Enter an asset number").max(50),
  serialNumber: optionalText(80),
  branchId: z.uuid("Select a branch"),
  purchaseDate: optionalDate,
  purchaseCost: optionalMoney,
  status: z.enum(["AVAILABLE", "DAMAGED"]).optional(),
  notes: optionalText(1000),
});

export const updateUnitSchema = unitSchema
  .omit({ status: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const unitStatusSchema = z.object({ status: z.enum(UNIT_STATUSES) });

const equipmentShape = {
  name: z.string().trim().min(2, "Enter the equipment name").max(120),
  code,
  categoryId: z.uuid("Select a category"),
  description: optionalText(2000),
  brand: optionalText(80),
  model: optionalText(80),
  manufacturer: optionalText(80),
  imageUrl: z
    .union([
      z.literal(""),
      z.url({ protocol: /^https$/, error: "Enter a link starting with https://" }).max(500),
    ])
    .optional(),
  unitOfMeasure: z.string().trim().min(1, "Enter a unit").max(20),
  rentalRate: optionalMoney,
  ratePeriod: z.union([z.literal(""), z.enum(RATE_PERIODS)]).optional(),
  securityDeposit: optionalMoney,
  replacementValue: optionalMoney,
  purchaseCost: optionalMoney,
  minStockLevel: z
    .string()
    .trim()
    .regex(/^$|^\d{1,7}$/, "Enter a whole number")
    .optional(),
  isActive: z.boolean().optional(),
};

/** Creation also takes the opening inventory, which must match the tracking type. */
export const equipmentSchema = z
  .object({
    ...equipmentShape,
    trackingType: z.enum(TRACKING_TYPES),
    units: z.array(unitSchema).max(200).optional(),
    initialStock: z
      .array(z.object({ branchId: z.uuid(), quantity }))
      .max(100)
      .optional(),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.units?.forEach((unit, index) => {
      if (seen.has(unit.assetNumber)) {
        context.addIssue({
          code: "custom",
          path: ["units", index, "assetNumber"],
          message: "Asset numbers must be different",
        });
      }
      seen.add(unit.assetNumber);
    });
  });

/** The tracking type is fixed once stock exists against it, so it cannot be edited. */
export const updateEquipmentSchema = z
  .object(equipmentShape)
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const equipmentStatusSchema = z.object({ isActive: z.boolean() });

export const adjustmentSchema = z
  .object({
    equipmentId: z.uuid("Select equipment"),
    branchId: z.uuid("Select a branch"),
    type: z.enum(ADJUSTMENT_TYPES),
    /** The amount to add or remove; for a correction, the counted total. */
    quantity: requiredQuantity,
    reason: z.string().trim().min(3, "Give a reason").max(200),
    notes: optionalText(1000),
  })
  .refine((value) => value.type === "CORRECTION" || value.quantity > 0, {
    path: ["quantity"],
    message: "Enter at least 1",
  });

export const maintenanceSchema = z.object({
  equipmentId: z.uuid("Select equipment"),
  unitId: z.union([z.literal(""), z.uuid()]).optional(),
  branchId: z.union([z.literal(""), z.uuid()]).optional(),
  quantity: quantity.min(1, "Enter at least 1").optional(),
  type: z.enum(MAINTENANCE_TYPES),
  status: z.enum(["PENDING", "IN_PROGRESS"]).optional(),
  reportedDate: z.iso.date("Enter the reported date"),
  description: z.string().trim().min(3, "Describe the problem").max(1000),
  notes: optionalText(2000),
  cost: optionalMoney,
});

export const updateMaintenanceSchema = maintenanceSchema
  .pick({ type: true, description: true, notes: true, cost: true, reportedDate: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const maintenanceStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]),
  completionDate: optionalDate,
  cost: optionalMoney,
  /** Where a serialized unit goes when the record closes. */
  unitStatus: z.enum(["AVAILABLE", "DAMAGED", "RETIRED"]).optional(),
});

export type CategoryInput = z.input<typeof categorySchema>;
export type CategoryData = z.output<typeof categorySchema>;
export type UpdateCategoryData = z.output<typeof updateCategorySchema>;
export type UnitInput = z.input<typeof unitSchema>;
export type UnitData = z.output<typeof unitSchema>;
export type UpdateUnitData = z.output<typeof updateUnitSchema>;
export type EquipmentInput = z.input<typeof equipmentSchema>;
export type EquipmentData = z.output<typeof equipmentSchema>;
export type UpdateEquipmentData = z.output<typeof updateEquipmentSchema>;
export type AdjustmentInput = z.input<typeof adjustmentSchema>;
export type AdjustmentData = z.output<typeof adjustmentSchema>;
export type MaintenanceInput = z.input<typeof maintenanceSchema>;
export type MaintenanceData = z.output<typeof maintenanceSchema>;
export type UpdateMaintenanceData = z.output<typeof updateMaintenanceSchema>;
export type MaintenanceStatusData = z.output<typeof maintenanceStatusSchema>;
