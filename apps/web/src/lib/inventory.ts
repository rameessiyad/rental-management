import type {
  MaintenanceStatus,
  MaintenanceType,
  MovementType,
  RatePeriod,
  TrackingType,
  UnitStatus,
} from "@rental/shared";

export const trackingLabels: Record<TrackingType, string> = {
  SERIALIZED: "Serialized",
  BULK: "Bulk quantity",
};

export const periodLabels: Record<RatePeriod, string> = {
  HOURLY: "Hourly",
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
};

export const unitStatusLabels: Record<UnitStatus, string> = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  RENTED: "Rented",
  MAINTENANCE: "Maintenance",
  DAMAGED: "Damaged",
  LOST: "Lost",
  RETIRED: "Retired",
};

export const movementLabels: Record<MovementType, string> = {
  INITIAL: "Opening stock",
  STOCK_IN: "Stock in",
  STOCK_OUT: "Stock out",
  CORRECTION: "Correction",
  DISPATCH: "Dispatched",
  RETURN: "Returned",
  WRITE_OFF: "Written off",
};

export const maintenanceTypeLabels: Record<MaintenanceType, string> = {
  REPAIR: "Repair",
  SERVICE: "Service",
  INSPECTION: "Inspection",
  OTHER: "Other",
};

export const maintenanceStatusLabels: Record<MaintenanceStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/** Amounts arrive as decimal strings in the company's currency. */
export function formatMoney(amount: string | null, currency: string | null | undefined) {
  if (amount === null) return null;
  if (!currency) return amount;
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(amount));
}
