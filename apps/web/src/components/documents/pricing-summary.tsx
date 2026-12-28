import { formatMoney } from "@/lib/inventory";

interface Totals {
  subtotal: string;
  itemDiscount: string;
  discount: string;
  chargesTotal: string;
  taxName: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  securityDeposit: string;
  grandTotal: string;
}

export function PricingSummary({ totals, currency }: { totals: Totals; currency?: string | null }) {
  const money = (value: string) => formatMoney(value, currency);
  const rows: [string, string | null, boolean?][] = [
    ["Subtotal", money(totals.subtotal)],
    ["Item discounts", `- ${money(totals.itemDiscount)}`],
    ["Overall discount", `- ${money(totals.discount)}`],
    ["Additional charges", money(totals.chargesTotal)],
    [`${totals.taxName} (${Number(totals.taxRate)}%)`, money(totals.taxAmount)],
    ["Rental total", money(totals.total), true],
    ["Security deposit (refundable)", money(totals.securityDeposit)],
    ["Grand total", money(totals.grandTotal), true],
  ];
  return (
    <dl className="ml-auto max-w-sm space-y-2 text-sm">
      {rows.map(([label, value, strong]) => (
        <div
          key={label}
          className={`flex justify-between gap-4 ${strong ? "border-t pt-2 text-base font-bold" : ""}`}
        >
          <dt>{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
