import { Permission, type Dashboard, type OrderStatus } from "@rental/shared";
import { db } from "../lib/prisma";
import { listBookings } from "./booking.service";
import type { TenantContext } from "./context.service";
import { listDispatches } from "./dispatch.service";
import { listQuotations } from "./quotation.service";
import { listOrders } from "./rental-order.service";
import { listReturns } from "./return.service";
import { getOverview } from "./stock.service";

const ON_HIRE: OrderStatus[] = ["PARTIALLY_DISPATCHED", "DISPATCHED", "PARTIALLY_RETURNED"];
const AWAITING: OrderStatus[] = ["CONFIRMED", "READY_FOR_DISPATCH"];
const page = { page: 1, pageSize: 5 };

async function stock(context: TenantContext): Promise<Dashboard["stock"]> {
  const { summary, items } = await getOverview(context, { status: "active" });
  const categories = new Map<string, { total: number; rented: number }>();
  for (const item of items) {
    const entry = categories.get(item.categoryName) ?? { total: 0, rented: 0 };
    categories.set(item.categoryName, {
      total: entry.total + item.total,
      rented: entry.rented + item.rented,
    });
  }
  const { total, available, rented, maintenance, lowStock } = summary;
  return {
    total,
    available,
    rented,
    maintenance,
    lowStock,
    categories: [...categories]
      .map(([name, value]) => ({ name, ...value }))
      .filter((category) => category.total > 0),
  };
}

async function orders(context: TenantContext, now: Date): Promise<Dashboard["orders"]> {
  const tenantId = context.id;
  const month = (back: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  const starts = [5, 4, 3, 2, 1, 0].map(month);
  const [active, overdue, toDispatch, recent, periods] = await Promise.all([
    db().rentalOrder.count({ where: { tenantId, status: { in: ON_HIRE } } }),
    db().rentalOrder.count({ where: { tenantId, status: { in: ON_HIRE }, endAt: { lt: now } } }),
    db().rentalOrder.count({ where: { tenantId, status: { in: AWAITING } } }),
    listOrders(context, { ...page, sort: "newest" }),
    // Two dates per order, counted here, rather than one query per month.
    db().rentalOrder.findMany({
      where: { tenantId, startAt: { lt: month(-1) }, endAt: { gt: starts[0] } },
      select: { startAt: true, endAt: true },
    }),
  ]);
  return {
    active,
    overdue,
    toDispatch,
    recent: recent.items,
    months: starts.map((start, index) => {
      const next = starts[index + 1] ?? month(-1);
      return {
        month: start.toISOString().slice(0, 7),
        count: periods.filter((row) => row.startAt < next && row.endAt > start).length,
      };
    }),
  };
}

async function bookings(context: TenantContext, now: Date): Promise<Dashboard["bookings"]> {
  const [upcoming, pending] = await Promise.all([
    listBookings(context, { ...page, status: "CONFIRMED", from: now.toISOString(), sort: "start" }),
    db().booking.count({ where: { tenantId: context.id, status: "PENDING" } }),
  ]);
  return { upcoming: upcoming.items, upcomingTotal: upcoming.total, pending };
}

async function returns(context: TenantContext): Promise<Dashboard["returns"]> {
  const tenantId = context.id;
  const [uninspected, openMissing, recent] = await Promise.all([
    db().equipmentReturn.count({ where: { tenantId, status: "RECEIVED" } }),
    db().returnInspection.count({
      where: { tenantId, condition: "MISSING", resolution: "OPEN" },
    }),
    listReturns(context, { ...page, sort: "newest" }),
  ]);
  return { uninspected, openMissing, recent: recent.items };
}

export async function getDashboard(context: TenantContext): Promise<Dashboard> {
  const now = new Date();
  const when = <T>(permission: Permission, load: () => Promise<T>) =>
    context.permissions.includes(permission) ? load() : Promise.resolve(null);

  const [currency, ...parts] = await Promise.all([
    db().tenant.findUniqueOrThrow({ where: { id: context.id }, select: { currency: true } }),
    when(Permission.EQUIPMENT_READ, () => stock(context)),
    when(Permission.ORDER_READ, () => orders(context, now)),
    when(Permission.BOOKING_READ, () => bookings(context, now)),
    // Through the list, so quotations past their validity are expired first.
    when(Permission.QUOTATION_READ, () =>
      listQuotations(context, { ...page, status: "SENT", sort: "newest" }),
    ),
    when(Permission.RETURN_READ, () => returns(context)),
    when(Permission.DISPATCH_READ, () => listDispatches(context, { ...page, sort: "newest" })),
  ] as const);
  const [equipment, rentalOrders, booked, sent, returned, dispatched] = parts;

  return {
    currency: currency.currency,
    stock: equipment,
    orders: rentalOrders,
    bookings: booked,
    quotationsSent: sent && sent.total,
    returns: returned,
    dispatches: dispatched && dispatched.items,
  };
}
