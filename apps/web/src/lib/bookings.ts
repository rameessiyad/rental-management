import type { BookingStatus } from "@rental/shared";

export const bookingStatusLabels: Record<BookingStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
};

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );

export const formatPeriod = (startAt: string, endAt: string) =>
  `${formatDateTime(startAt)} → ${formatDateTime(endAt)}`;

const pad = (value: number) => String(value).padStart(2, "0");

export const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** For a datetime-local input, which works in the browser's own time zone. */
export function toDateTimeInput(iso: string) {
  const date = new Date(iso);
  return `${toDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Back to an instant. Empty or unreadable input stays empty, so validation reports it. */
export function fromDateTimeInput(value: string) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date.toISOString() : "";
}
