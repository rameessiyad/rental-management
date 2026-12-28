// The one quotation and order calculation: the API stores its results and the form previews
// them. Arithmetic is on whole hundredths, so there is no floating point drift.
import type { RatePeriod } from "./schemas/inventory";
import { rateUnits } from "./schemas/booking";

export interface PriceInput {
  startAt: string | Date;
  endAt: string | Date;
  items: { quantity: number; rate: string; ratePeriod: RatePeriod; discount: string }[];
  charges: { amount: string }[];
  /** Off the whole document, after line discounts. */
  discount: string;
  /** Percent, such as "18". */
  taxRate: string;
  securityDeposit: string;
}

const cents = (value: string) => Math.round((Number(value) || 0) * 100);
const money = (value: number) => (value / 100).toFixed(2);

export function priceDocument(input: PriceInput) {
  const problems: { path: string; message: string }[] = [];
  const start = new Date(input.startAt);
  const end = new Date(input.endAt);

  const lines = input.items.map((item, index) => {
    const units = rateUnits(start, end, item.ratePeriod);
    const gross = cents(item.rate) * units * item.quantity;
    const discount = cents(item.discount);
    if (discount > gross) {
      problems.push({
        path: `items.${index}.discount`,
        message: "The discount is more than the line amount",
      });
    }
    return { units, gross, discount, amount: Math.max(0, gross - discount) };
  });

  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const subtotal = sum(lines.map((line) => line.gross));
  const itemDiscount = sum(lines.map((line) => line.discount));
  const net = sum(lines.map((line) => line.amount));
  const discount = cents(input.discount);
  if (discount > net) {
    problems.push({ path: "discount", message: "The discount is more than the items total" });
  }
  const charges = sum(input.charges.map((charge) => cents(charge.amount)));
  const taxable = Math.max(0, net - discount) + charges;
  // The rate has two decimals, so it is a whole number of basis points.
  const tax = Math.round((taxable * cents(input.taxRate)) / 10_000);
  // The deposit is refundable: not taxed, and not part of the rental total.
  const total = taxable + tax;
  const deposit = cents(input.securityDeposit);

  return {
    lines: lines.map((line) => ({
      units: line.units,
      gross: money(line.gross),
      discount: money(line.discount),
      amount: money(line.amount),
    })),
    subtotal: money(subtotal),
    itemDiscount: money(itemDiscount),
    discount: money(discount),
    chargesTotal: money(charges),
    taxable: money(taxable),
    taxAmount: money(tax),
    total: money(total),
    securityDeposit: money(deposit),
    grandTotal: money(total + deposit),
    problems,
  };
}
