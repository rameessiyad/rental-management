"use client";

import {
  createBookingSchema,
  rateUnits,
  updateBookingSchema,
  type AvailabilityItem,
  type BookingDetail,
  type BookingUnit,
  type BranchDetail,
  type CreateBookingData,
  type RatePeriod,
  type TrackingType,
} from "@rental/shared";
import { Plus, Search, Trash2 } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { SectionCard } from "@/components/common/section-card";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { CustomerLookup } from "@/components/customers/customer-lookup";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { fromDateTimeInput, toDateTimeInput } from "@/lib/bookings";
import { formatMoney, periodLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";

interface Line {
  equipmentId: string;
  name: string;
  code: string;
  trackingType: TrackingType;
  quantity: string;
  /** Units picked by hand; the rest are assigned by the system. */
  unitIds: string[];
  /** Labels for units already picked, so one that is no longer free can still be unticked. */
  known: BookingUnit[];
  /** The price a confirmed booking was agreed at. */
  agreed?: { rate: string; period: RatePeriod };
}

const linesOf = (booking: BookingDetail): Line[] =>
  booking.items.map((item) => ({
    equipmentId: item.equipmentId,
    name: item.name,
    code: item.code,
    trackingType: item.trackingType,
    quantity: String(item.quantity),
    unitIds: item.units.filter((unit) => unit.chosen).map((unit) => unit.id),
    known: item.units,
    agreed:
      booking.status === "CONFIRMED" && item.rate && item.ratePeriod
        ? { rate: item.rate, period: item.ratePeriod }
        : undefined,
  }));

export function BookingForm({ booking }: { booking?: BookingDetail }) {
  const router = useRouter();
  const currency = useCurrency();
  const branches = useApi<BranchDetail[]>("/branches");

  const [customer, setCustomer] = useState(
    booking ? { id: booking.customerId, name: booking.customerName } : null,
  );
  const [chosenBranch, setBranch] = useState(booking?.branchId ?? "");
  const [start, setStart] = useState(booking ? toDateTimeInput(booking.startAt) : "");
  const [end, setEnd] = useState(booking ? toDateTimeInput(booking.endAt) : "");
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [remarks, setRemarks] = useState(booking?.internalRemarks ?? "");
  const [lines, setLines] = useState<Line[]>(booking ? linesOf(booking) : []);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = branches.data?.filter((b) => b.isActive || b.id === booking?.branchId) ?? [];
  const branchId = chosenBranch || options.find((b) => b.isDefault)?.id || "";
  const startAt = fromDateTimeInput(start);
  const endAt = fromDateTimeInput(end);
  const ready = Boolean(branchId && startAt && endAt && endAt > startAt);

  const query = new URLSearchParams({ branchId, startAt, endAt });
  if (booking) query.set("excludeBookingId", booking.id);
  const availability = useApi<AvailabilityItem[]>(ready ? `/availability?${query}` : null);
  const rows = ready ? availability.data : null;

  const term = search.trim().toLowerCase();
  const matches = (rows ?? []).filter(
    (row) =>
      !lines.some((line) => line.equipmentId === row.equipmentId) &&
      `${row.name} ${row.code} ${row.categoryName}`.toLowerCase().includes(term),
  );

  function amountOf(line: Line) {
    const row = rows?.find((candidate) => candidate.equipmentId === line.equipmentId);
    const quantity = Number(line.quantity) || 0;
    if (!ready) return null;
    if (line.agreed) {
      const units = rateUnits(new Date(startAt), new Date(endAt), line.agreed.period);
      return Number(line.agreed.rate) * units * quantity;
    }
    return row ? Number(row.unitAmount) * quantity : null;
  }
  const total = lines.reduce((sum, line) => sum + (amountOf(line) ?? 0), 0);

  const update = (id: string, change: Partial<Line>) =>
    setLines(lines.map((line) => (line.equipmentId === id ? { ...line, ...change } : line)));

  async function save(intent?: CreateBookingData["intent"]) {
    const values = {
      customerId: customer?.id ?? "",
      branchId,
      startAt,
      endAt,
      notes,
      internalRemarks: remarks,
      items: lines.map((line) => ({
        equipmentId: line.equipmentId,
        quantity: Number(line.quantity),
        unitIds: line.unitIds,
      })),
    };
    const parsed = booking
      ? updateBookingSchema.safeParse(values)
      : createBookingSchema.safeParse({ ...values, intent });
    setFailure(null);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      setFailure("Check the highlighted fields.");
      return;
    }

    setErrors({});
    setSaving(true);
    const result = booking
      ? await api<BookingDetail>("PATCH", `/bookings/${booking.id}`, parsed.data)
      : await api<BookingDetail>("POST", "/bookings", parsed.data);
    if (result.success) {
      toast.success(booking ? "Booking saved" : `${result.data.number} created`);
      router.push(`/bookings/${result.data.id}` as Route);
      return;
    }
    setSaving(false);
    setFailure(result.error.message);
    setErrors(
      Object.fromEntries(
        (result.error.details ?? []).map((d) => [d.path.replace(/^body\./, ""), d.message]),
      ),
    );
    // Stock may have moved since it was last shown.
    void availability.reload();
  }

  return (
    <PageContainer>
      <PageHeader
        title={booking ? `Edit ${booking.number}` : "New booking"}
        description="Availability is checked again when the booking is held or confirmed."
      />
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <SectionCard title="Customer">
        {customer ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-bold">{customer.name}</p>
            <Button variant="outline" size="sm" onClick={() => setCustomer(null)}>
              Change
            </Button>
          </div>
        ) : (
          <CustomerLookup id="customer" onSelect={setCustomer} />
        )}
        {errors.customerId && (
          <p role="alert" className="text-destructive mt-2 text-xs font-bold">
            {errors.customerId}
          </p>
        )}
      </SectionCard>

      <SectionCard title="Rental period">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <SelectField
            id="branch"
            label="Branch"
            placeholder="Select a branch"
            options={options.map((b) => [b.id, b.name])}
            value={branchId}
            error={errors.branchId}
            onChange={(event) => {
              setBranch(event.target.value);
              // Units belong to a branch.
              setLines(lines.map((line) => ({ ...line, unitIds: [] })));
            }}
          />
          <TextField
            id="startAt"
            type="datetime-local"
            label="Start"
            value={start}
            error={errors.startAt}
            onChange={(event) => setStart(event.target.value)}
          />
          <TextField
            id="endAt"
            type="datetime-local"
            label="Expected return"
            value={end}
            error={
              errors.endAt ??
              (startAt && endAt && endAt <= startAt
                ? "The return must be after the start"
                : undefined)
            }
            onChange={(event) => setEnd(event.target.value)}
          />
        </div>
      </SectionCard>

      <SectionCard title="Equipment" description="Return time is not included in the period.">
        <div className="space-y-4">
          {lines.map((line, index) => {
            const row = rows?.find((candidate) => candidate.equipmentId === line.equipmentId);
            const short = row && Number(line.quantity) > row.available;
            const amount = amountOf(line);
            const units = row
              ? [
                  ...row.units,
                  ...line.known.filter(
                    (unit) =>
                      line.unitIds.includes(unit.id) && !row.units.some((u) => u.id === unit.id),
                  ),
                ]
              : [];
            const problem =
              errors[`items.${index}.quantity`] ??
              errors[`items.${index}.unitIds`] ??
              errors[`items.${index}.equipmentId`];
            return (
              <div key={line.equipmentId} className="space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-40 flex-1">
                    <p className="font-bold">{line.name}</p>
                    <p className="text-muted-foreground text-xs">{line.code}</p>
                    {row && (
                      <p
                        className={`text-xs font-bold ${short ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {row.available} of {row.capacity} available for this period
                      </p>
                    )}
                  </div>
                  <label className="text-xs font-bold">
                    Quantity
                    <Input
                      type="number"
                      min={1}
                      className="mt-1 w-24"
                      value={line.quantity}
                      aria-invalid={Boolean(problem || short)}
                      onChange={(event) =>
                        update(line.equipmentId, { quantity: event.target.value })
                      }
                    />
                  </label>
                  <p className="w-28 text-right font-bold tabular-nums">
                    {amount === null ? "—" : formatMoney(amount.toFixed(2), currency)}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${line.name}`}
                    onClick={() => setLines(lines.filter((other) => other !== line))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                {line.trackingType === "SERIALIZED" && units.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">
                      Choose units ({line.unitIds.length} picked, the rest assigned automatically)
                    </summary>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {units.map((unit) => (
                        <label key={unit.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={line.unitIds.includes(unit.id)}
                            onCheckedChange={(checked) =>
                              update(line.equipmentId, {
                                unitIds: checked
                                  ? [...line.unitIds, unit.id]
                                  : line.unitIds.filter((id) => id !== unit.id),
                                known: units,
                              })
                            }
                          />
                          {unit.assetNumber}
                          {!row?.units.some((u) => u.id === unit.id) && " (not free)"}
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                {problem && (
                  <p role="alert" className="text-destructive text-xs font-bold">
                    {problem}
                  </p>
                )}
              </div>
            );
          })}
          {errors.items && (
            <p role="alert" className="text-destructive text-xs font-bold">
              {errors.items}
            </p>
          )}

          {!ready ? (
            <p className="text-muted-foreground text-sm">
              Choose a branch and rental period to see what is available.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  type="search"
                  aria-label="Search equipment"
                  placeholder="Search equipment by name, code or category"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              {availability.error && <FormAlert tone="error">{availability.error}</FormAlert>}
              {!rows ? (
                <p role="status" className="text-muted-foreground text-sm">
                  Checking availability…
                </p>
              ) : (
                <ul className="max-h-72 overflow-y-auto rounded-md border">
                  {matches.map((row) => (
                    <li
                      key={row.equipmentId}
                      className="flex items-center justify-between gap-3 border-b px-3 py-2 last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{row.name}</p>
                        <p className="text-muted-foreground text-xs">
                          {row.code} · {row.categoryName} ·{" "}
                          {row.rate && row.ratePeriod
                            ? `${formatMoney(row.rate, currency)} ${periodLabels[row.ratePeriod].toLowerCase()}`
                            : "No rate"}{" "}
                          · {row.available} available
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={row.available === 0}
                        onClick={() =>
                          setLines([
                            ...lines,
                            {
                              equipmentId: row.equipmentId,
                              name: row.name,
                              code: row.code,
                              trackingType: row.trackingType,
                              quantity: "1",
                              unitIds: [],
                              known: [],
                            },
                          ])
                        }
                      >
                        <Plus />
                        Add
                      </Button>
                    </li>
                  ))}
                  {matches.length === 0 && (
                    <li className="text-muted-foreground px-3 py-2 text-sm">
                      No matching equipment
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}

          <p className="flex justify-between border-t pt-3 font-bold">
            <span>Estimated total</span>
            <span className="tabular-nums">{formatMoney(total.toFixed(2), currency)}</span>
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Notes">
        <div className="grid gap-4 md:grid-cols-2">
          <TextareaField
            id="notes"
            label="Booking notes"
            value={notes}
            error={errors.notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <TextareaField
            id="internalRemarks"
            label="Internal remarks"
            value={remarks}
            error={errors.internalRemarks}
            onChange={(event) => setRemarks(event.target.value)}
          />
        </div>
      </SectionCard>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={() => router.back()}>
          Cancel
        </Button>
        {booking ? (
          <Button disabled={saving} onClick={() => void save()}>
            Save changes
          </Button>
        ) : (
          <>
            <Button variant="outline" disabled={saving} onClick={() => void save("DRAFT")}>
              Save draft
            </Button>
            <Button variant="outline" disabled={saving} onClick={() => void save("HOLD")}>
              Save as pending
            </Button>
            <Button disabled={saving} onClick={() => void save("CONFIRM")}>
              Confirm booking
            </Button>
          </>
        )}
      </div>
    </PageContainer>
  );
}
