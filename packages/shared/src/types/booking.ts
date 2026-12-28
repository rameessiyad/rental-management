import type { BookingStatus } from "../schemas/booking";
import type { RatePeriod, TrackingType } from "../schemas/inventory";

export interface BookingSummary {
  id: string;
  number: string;
  status: BookingStatus;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  branchId: string;
  branchName: string;
  startAt: string;
  endAt: string;
  totalItems: number;
  totalAmount: string;
  /** Set while PENDING with a hold policy; in the past once the hold has lapsed. */
  holdExpiresAt: string | null;
  createdAt: string;
}

export interface BookingUnit {
  id: string;
  assetNumber: string;
  serialNumber: string | null;
}

export interface BookingItemDetail {
  equipmentId: string;
  name: string;
  code: string;
  categoryName: string;
  trackingType: TrackingType;
  quantity: number;
  rate: string | null;
  ratePeriod: RatePeriod | null;
  amount: string;
  units: (BookingUnit & { chosen: boolean })[];
  /** What this booking could have for its period. Null once cancelled or completed. */
  available: number | null;
  /** More is asked for than can be supplied, or an assigned unit is no longer usable. */
  shortage: boolean;
}

export interface BookingDetail extends BookingSummary {
  customerCode: string;
  customerEmail: string | null;
  notes: string | null;
  internalRemarks: string | null;
  createdBy: string;
  /** Set once a rental order exists; the booking is then managed through it. */
  order: { id: string; number: string } | null;
  items: BookingItemDetail[];
  history: { from: BookingStatus | null; to: BookingStatus; by: string; at: string }[];
}

export interface BookingPage {
  items: BookingSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AvailabilityItem {
  equipmentId: string;
  name: string;
  code: string;
  categoryName: string;
  trackingType: TrackingType;
  /** Usable stock at the branch, before other bookings. */
  capacity: number;
  available: number;
  rate: string | null;
  ratePeriod: RatePeriod | null;
  /** Charge for one item over the requested period. */
  unitAmount: string;
  /** Serialized only: the units free for the whole period. */
  units: BookingUnit[];
}

export interface CalendarData {
  equipment: { id: string; name: string; code: string };
  periods: { startAt: string; endAt: string; capacity: number; available: number }[];
  bookings: {
    id: string;
    number: string;
    customerName: string;
    status: BookingStatus;
    startAt: string;
    endAt: string;
    quantity: number;
  }[];
  maintenance: { id: string; from: string; to: string | null; quantity: number }[];
}
