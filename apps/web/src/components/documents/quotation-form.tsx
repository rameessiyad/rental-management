"use client";

import {
  Permission,
  priceDocument,
  quotationSchema,
  RATE_PERIODS,
  type AvailabilityItem,
  type BookingDetail,
  type BranchDetail,
  type DocumentDetail,
  type DocumentSettings,
  type RatePeriod,
} from "@rental/shared";
import { Plus, Search, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useSession } from "@/components/auth/session-provider";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { CustomerLookup } from "@/components/customers/customer-lookup";
import { PricingSummary } from "@/components/documents/pricing-summary";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { fromDateTimeInput, toDateInput, toDateTimeInput } from "@/lib/bookings";
import { formatMoney, periodLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";

interface Line {
  equipmentId: string;
  name: string;
  quantity: string;
  rate: string;
  ratePeriod: RatePeriod;
  discount: string;
}

interface Props {
  settings: DocumentSettings;
  quotation?: DocumentDetail;
  /** The booking a new quotation is made from. */
  booking?: BookingDetail;
  /** Shown under the page title. */
  picker?: ReactNode;
}

function initialLines({ quotation, booking }: Props): Line[] {
  if (quotation) {
    return quotation.items.map((item) => ({
      equipmentId: item.equipmentId,
      name: item.name,
      quantity: String(item.quantity),
      rate: item.rate,
      ratePeriod: item.ratePeriod,
      discount: item.discount,
    }));
  }
  return (booking?.items ?? []).map((item) => ({
    equipmentId: item.equipmentId,
    name: item.name,
    quantity: String(item.quantity),
    rate: item.rate ?? "0",
    ratePeriod: item.ratePeriod ?? "DAILY",
    discount: "0",
  }));
}

export function QuotationForm(props: Props) {
  const { settings, quotation, booking } = props;
  const source = quotation ?? booking;
  const bookingId = quotation ? quotation.booking?.id : booking?.id;
  const router = useRouter();
  const currency = useCurrency();
  const { tenant } = useSession();
  const branches = useApi<BranchDetail[]>("/branches");

  const [customer, setCustomer] = useState(
    source ? { id: source.customerId, name: source.customerName } : null,
  );
  const [chosenBranch, setBranch] = useState(source?.branchId ?? "");
  const [dates, setDates] = useState(() => {
    const now = new Date();
    const until = new Date();
    until.setDate(until.getDate() + settings.quotationValidityDays);
    return {
      quotationDate: quotation?.quotationDate ?? toDateInput(now),
      validUntil: quotation?.validUntil ?? toDateInput(until),
      start: source ? toDateTimeInput(source.startAt) : "",
      end: source ? toDateTimeInput(source.endAt) : "",
    };
  });
  const [lines, setLines] = useState(() => initialLines(props));
  const [charges, setCharges] = useState(quotation?.charges ?? []);
  const [discount, setDiscount] = useState(quotation?.discount ?? "");
  const [deposit, setDeposit] = useState(quotation?.securityDeposit ?? "");
  const [notes, setNotes] = useState(quotation?.notes ?? "");
  const [terms, setTerms] = useState(quotation ? (quotation.terms ?? "") : settings.quotationTerms);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = branches.data?.filter((b) => b.isActive || b.id === source?.branchId) ?? [];
  const branchId = chosenBranch || options.find((b) => b.isDefault)?.id || "";
  const startAt = fromDateTimeInput(dates.start);
  const endAt = fromDateTimeInput(dates.end);
  const ready = Boolean(branchId && startAt && endAt && endAt > startAt);
  const mayChangeTerms = tenant?.permissions.includes(Permission.QUOTATION_APPROVE);

  const query = new URLSearchParams({ branchId, startAt, endAt });
  if (bookingId) query.set("excludeBookingId", bookingId);
  const availability = useApi<AvailabilityItem[]>(ready ? `/availability?${query}` : null);
  const rows = ready ? availability.data : null;
  const term = search.trim().toLowerCase();
  const matches = (rows ?? []).filter(
    (row) =>
      !lines.some((line) => line.equipmentId === row.equipmentId) &&
      `${row.name} ${row.code} ${row.categoryName}`.toLowerCase().includes(term),
  );

  const price = priceDocument({
    startAt: ready ? startAt : new Date(0),
    endAt: ready ? endAt : new Date(0),
    items: lines.map((line) => ({ ...line, quantity: Number(line.quantity) || 0 })),
    charges,
    discount,
    taxRate: settings.taxRate,
    securityDeposit: deposit,
  });

  const update = (index: number, change: Partial<Line>) =>
    setLines(lines.map((line, at) => (at === index ? { ...line, ...change } : line)));
  const setDate = (key: keyof typeof dates, value: string) => setDates({ ...dates, [key]: value });

  async function save() {
    const values = {
      bookingId,
      customerId: customer?.id ?? "",
      branchId,
      quotationDate: dates.quotationDate,
      validUntil: dates.validUntil,
      startAt,
      endAt,
      items: lines.map(({ equipmentId, quantity, rate, ratePeriod, discount: off }) => ({
        equipmentId,
        quantity: Number(quantity),
        rate,
        ratePeriod,
        discount: off,
      })),
      charges,
      discount,
      securityDeposit: deposit,
      notes,
      terms: mayChangeTerms ? terms : undefined,
    };
    const parsed = quotationSchema.safeParse(values);
    setFailure(null);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      setFailure("Check the highlighted fields.");
      return;
    }
    setErrors({});
    setSaving(true);
    // The values as entered: the server parses them itself.
    const result = quotation
      ? await api<DocumentDetail>("PATCH", `/quotations/${quotation.id}`, values)
      : await api<DocumentDetail>("POST", "/quotations", values);
    if (result.success) {
      toast.success(quotation ? "Quotation saved" : `${result.data.number} created`);
      router.push(`/quotations/${result.data.id}` as Route);
      return;
    }
    setSaving(false);
    setFailure(result.error.message);
    setErrors(
      Object.fromEntries(
        (result.error.details ?? []).map((d) => [d.path.replace(/^body\./, ""), d.message]),
      ),
    );
  }

  const problem = (path: string) =>
    errors[path] ?? price.problems.find((p) => p.path === path)?.message;
  const alert = (message?: string) =>
    message && (
      <p role="alert" className="text-destructive text-xs font-bold">
        {message}
      </p>
    );

  return (
    <PageContainer>
      <PageHeader
        title={quotation ? `Edit ${quotation.number}` : "New quotation"}
        description={
          booking ? `From booking ${booking.number}` : "A quotation does not reserve any stock."
        }
      />
      {props.picker}
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <SectionCard
        title="Customer"
        action={
          !bookingId && (
            <Button variant="link" className="h-auto p-0" asChild>
              <Link href={"/customers/new" as Route} target="_blank">
                New customer (opens a new tab)
              </Link>
            </Button>
          )
        }
      >
        {customer ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-bold">{customer.name}</p>
            {!bookingId && (
              <Button variant="outline" size="sm" onClick={() => setCustomer(null)}>
                Change
              </Button>
            )}
          </div>
        ) : (
          <CustomerLookup id="customer" onSelect={setCustomer} />
        )}
        {alert(errors.customerId)}
      </SectionCard>

      <SectionCard title="Dates and branch">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <SelectField
            id="branch"
            label="Branch"
            placeholder="Select a branch"
            options={options.map((b) => [b.id, b.name])}
            value={branchId}
            disabled={Boolean(bookingId)}
            error={errors.branchId}
            onChange={(event) => setBranch(event.target.value)}
          />
          <TextField
            id="quotationDate"
            type="date"
            label="Quotation date"
            value={dates.quotationDate}
            error={errors.quotationDate}
            onChange={(event) => setDate("quotationDate", event.target.value)}
          />
          <TextField
            id="validUntil"
            type="date"
            label="Valid until"
            value={dates.validUntil}
            error={errors.validUntil}
            onChange={(event) => setDate("validUntil", event.target.value)}
          />
          <TextField
            id="startAt"
            type="datetime-local"
            label="Rental start"
            value={dates.start}
            error={errors.startAt}
            onChange={(event) => setDate("start", event.target.value)}
          />
          <TextField
            id="endAt"
            type="datetime-local"
            label="Return"
            value={dates.end}
            error={errors.endAt}
            onChange={(event) => setDate("end", event.target.value)}
          />
        </div>
      </SectionCard>

      <SectionCard title="Equipment">
        <div className="space-y-4">
          {lines.map((line, index) => {
            const row = rows?.find((candidate) => candidate.equipmentId === line.equipmentId);
            const priced = price.lines[index]!;
            const short = row && Number(line.quantity) > row.available;
            return (
              <div key={line.equipmentId} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{line.name}</p>
                    {row && (
                      <p
                        className={`text-xs font-bold ${short ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {row.available} available for this period
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-right font-bold tabular-nums">
                      {ready ? formatMoney(priced.amount, currency) : "—"}
                      {ready && (
                        <span className="text-muted-foreground block text-xs font-normal">
                          {priced.units} × {periodLabels[line.ratePeriod].toLowerCase()}
                        </span>
                      )}
                    </p>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${line.name}`}
                      onClick={() => setLines(lines.filter((_, at) => at !== index))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  {(
                    [
                      ["quantity", "Quantity"],
                      ["rate", "Rate"],
                      ["discount", "Line discount"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="text-xs font-bold">
                      {label}
                      <Input
                        inputMode="decimal"
                        className="mt-1"
                        value={line[key]}
                        aria-invalid={Boolean(problem(`items.${index}.${key}`))}
                        onChange={(event) => update(index, { [key]: event.target.value })}
                      />
                    </label>
                  ))}
                  <label className="text-xs font-bold">
                    Charged
                    <NativeSelect
                      className="mt-1"
                      value={line.ratePeriod}
                      onChange={(event) =>
                        update(index, { ratePeriod: event.target.value as RatePeriod })
                      }
                    >
                      {RATE_PERIODS.map((period) => (
                        <option key={period} value={period}>
                          {periodLabels[period]}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                </div>
                {alert(
                  problem(`items.${index}.quantity`) ??
                    problem(`items.${index}.rate`) ??
                    problem(`items.${index}.discount`) ??
                    problem(`items.${index}.equipmentId`),
                )}
              </div>
            );
          })}
          {alert(errors.items)}
          {!ready ? (
            <p className="text-muted-foreground text-sm">
              Choose a branch and rental period to add equipment and see what is available.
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
              <ul className="max-h-64 overflow-y-auto rounded-md border">
                {matches.map((row) => (
                  <li
                    key={row.equipmentId}
                    className="flex items-center justify-between gap-3 border-b px-3 py-2 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{row.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {row.code} · {row.available} available ·{" "}
                        {row.rate && row.ratePeriod
                          ? `${formatMoney(row.rate, currency)} ${periodLabels[row.ratePeriod].toLowerCase()}`
                          : "No rate"}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setLines([
                          ...lines,
                          {
                            equipmentId: row.equipmentId,
                            name: row.name,
                            quantity: "1",
                            rate: row.rate ?? "0",
                            ratePeriod: row.ratePeriod ?? "DAILY",
                            discount: "0",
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
                    {rows ? "No matching equipment" : "Checking availability…"}
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Pricing">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            {charges.map((charge, index) => (
              <div key={index} className="flex items-end gap-2">
                {(["label", "amount"] as const).map((key) => (
                  <label key={key} className="flex-1 text-xs font-bold capitalize">
                    {key === "label" ? "Charge" : "Amount"}
                    <Input
                      className="mt-1"
                      value={charge[key]}
                      aria-invalid={Boolean(errors[`charges.${index}.${key}`])}
                      onChange={(event) =>
                        setCharges(
                          charges.map((other, at) =>
                            at === index ? { ...other, [key]: event.target.value } : other,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove charge"
                  onClick={() => setCharges(charges.filter((_, at) => at !== index))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={charges.length >= 10}
              onClick={() => setCharges([...charges, { label: "", amount: "" }])}
            >
              <Plus />
              Add charge
            </Button>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <TextField
                id="discount"
                label="Overall discount"
                inputMode="decimal"
                value={discount}
                error={problem("discount")}
                onChange={(event) => setDiscount(event.target.value)}
              />
              <TextField
                id="securityDeposit"
                label="Security deposit"
                inputMode="decimal"
                value={deposit}
                error={errors.securityDeposit}
                onChange={(event) => setDeposit(event.target.value)}
              />
            </div>
          </div>
          <PricingSummary
            totals={{ ...price, taxName: settings.taxName, taxRate: settings.taxRate }}
            currency={currency}
          />
        </div>
      </SectionCard>

      <SectionCard title="Terms and notes">
        <div className="grid gap-4 md:grid-cols-2">
          <TextareaField
            id="terms"
            label={mayChangeTerms ? "Terms and conditions" : "Terms (company standard)"}
            value={terms}
            disabled={!mayChangeTerms}
            error={errors.terms}
            onChange={(event) => setTerms(event.target.value)}
          />
          <TextareaField
            id="notes"
            label="Notes (printed on the quotation)"
            value={notes}
            error={errors.notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </SectionCard>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={() => router.back()}>
          Cancel
        </Button>
        <Button disabled={saving} onClick={() => void save()}>
          {quotation ? "Save changes" : "Save draft"}
        </Button>
      </div>
    </PageContainer>
  );
}
