import {
  availabilityQuerySchema,
  bookingListQuerySchema,
  calendarQuerySchema,
  createBookingSchema,
  Permission,
  updateBookingSchema,
  uuidSchema,
  type AvailabilityQuery,
  type BookingData,
  type BookingListQuery,
  type CalendarQuery,
  type CreateBookingData,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import { handle } from "../../lib/handle";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import * as availability from "../../services/availability.service";
import * as bookings from "../../services/booking.service";

export function bookingRoutes(): Router {
  const router = Router();
  const read = [requireAuth, requirePermission(Permission.BOOKING_READ)];
  const manage = [requireAuth, requirePermission(Permission.BOOKING_MANAGE)];
  const params = z.object({ id: uuidSchema });

  router.get(
    "/availability",
    ...read,
    validate({ query: availabilityQuerySchema }),
    handle((tenant, { query }) =>
      availability.searchAvailability(tenant, query as unknown as AvailabilityQuery),
    ),
  );
  router.get(
    "/availability/calendar",
    ...read,
    validate({ query: calendarQuerySchema }),
    handle((tenant, { query }) => availability.calendar(tenant, query as unknown as CalendarQuery)),
  );

  router.get(
    "/bookings",
    ...read,
    validate({ query: bookingListQuerySchema }),
    handle((tenant, { query }) =>
      bookings.listBookings(tenant, query as unknown as BookingListQuery),
    ),
  );
  router.post(
    "/bookings",
    ...manage,
    validate({ body: createBookingSchema }),
    handle<CreateBookingData>((tenant, { body }) => bookings.createBooking(tenant, body), 201),
  );
  router.get(
    "/bookings/:id",
    ...read,
    validate({ params }),
    handle((tenant, { id }) => bookings.getBooking(tenant, id)),
  );
  router.patch(
    "/bookings/:id",
    ...manage,
    validate({ params, body: updateBookingSchema }),
    handle<BookingData>((tenant, { id, body }) => bookings.updateBooking(tenant, id, body)),
  );
  for (const action of ["hold", "confirm", "cancel", "complete"] as const) {
    router.post(
      `/bookings/:id/${action}`,
      ...manage,
      validate({ params }),
      handle((tenant, { id }) => bookings.changeStatus(tenant, id, action)),
    );
  }

  return router;
}
