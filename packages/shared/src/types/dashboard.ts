import type { BookingSummary } from "./booking";
import type { OrderStatus } from "../schemas/document";
import type { DocumentSummary } from "./document";
import type { MovementSummary } from "./fulfilment";

/** Everything the dashboard shows. A part the role may not read is null. */
export interface Dashboard {
  currency: string | null;
  stock: {
    total: number;
    available: number;
    rented: number;
    maintenance: number;
    lowStock: number;
    categories: { name: string; total: number; rented: number }[];
  } | null;
  orders: {
    active: number;
    overdue: number;
    toDispatch: number;
    recent: DocumentSummary<OrderStatus>[];
    /** Orders whose rental period falls in each of the last six months, "YYYY-MM" (UTC). */
    months: { month: string; count: number }[];
  } | null;
  bookings: { upcoming: BookingSummary[]; upcomingTotal: number; pending: number } | null;
  quotationsSent: number | null;
  returns: { uninspected: number; openMissing: number; recent: MovementSummary<string>[] } | null;
  dispatches: MovementSummary<string>[] | null;
}
