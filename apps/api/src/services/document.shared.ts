import { priceDocument, type DocumentLine, type PriceInput } from "@rental/shared";
import { HttpError } from "../lib/http-error";
import type { Prisma } from "../generated/prisma/client";

// What quotations and rental orders have in common: their priced part.

export const include = {
  customer: true,
  branch: { select: { name: true } },
  createdBy: { select: { user: { select: { fullName: true } } } },
  items: { orderBy: { position: "asc" as const } },
  history: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] },
};

/** The columns both tables store, computed from what was entered. */
export function priced(
  input: PriceInput & { charges: { label: string; amount: string }[] },
  taxName: string,
) {
  const result = priceDocument(input);
  if (result.problems.length > 0) {
    const details = result.problems.map((p) => ({ path: `body.${p.path}`, message: p.message }));
    throw HttpError.conflict(details.map((d) => d.message).join(". "), details);
  }
  return {
    lines: result.lines,
    columns: {
      charges: input.charges,
      subtotal: result.subtotal,
      itemDiscount: result.itemDiscount,
      discount: result.discount,
      chargesTotal: result.chargesTotal,
      taxName,
      taxRate: input.taxRate,
      taxAmount: result.taxAmount,
      total: result.total,
      securityDeposit: result.securityDeposit,
      grandTotal: result.grandTotal,
    },
  };
}

type Amounts = Record<
  | "subtotal"
  | "itemDiscount"
  | "discount"
  | "chargesTotal"
  | "taxRate"
  | "taxAmount"
  | "total"
  | "securityDeposit"
  | "grandTotal",
  Prisma.Decimal
>;

export const charges = (value: Prisma.JsonValue) => value as { label: string; amount: string }[];

/** The priced columns as they are sent, or copied from a quotation to its order. */
export const amounts = (row: Amounts) => ({
  subtotal: row.subtotal.toString(),
  itemDiscount: row.itemDiscount.toString(),
  discount: row.discount.toString(),
  chargesTotal: row.chargesTotal.toString(),
  taxRate: row.taxRate.toString(),
  taxAmount: row.taxAmount.toString(),
  total: row.total.toString(),
  securityDeposit: row.securityDeposit.toString(),
  grandTotal: row.grandTotal.toString(),
});

type ItemRow = Prisma.QuotationItemGetPayload<object> | Prisma.RentalOrderItemGetPayload<object>;

export const toLine = (item: ItemRow, available: number | null = null): DocumentLine => ({
  equipmentId: item.equipmentId,
  name: item.name,
  code: item.code,
  description: item.description,
  quantity: item.quantity,
  rate: item.rate.toString(),
  ratePeriod: item.ratePeriod,
  rateUnits: item.rateUnits,
  gross: item.gross.toString(),
  discount: item.discount.toString(),
  amount: item.amount.toString(),
  available,
});

/** A stored line without its ids, to copy into another table. */
export const copyLine = (item: ItemRow) => ({
  equipmentId: item.equipmentId,
  position: item.position,
  name: item.name,
  code: item.code,
  description: item.description,
  quantity: item.quantity,
  rate: item.rate,
  ratePeriod: item.ratePeriod,
  rateUnits: item.rateUnits,
  gross: item.gross,
  discount: item.discount,
  amount: item.amount,
});

export const today = () => new Date(new Date().toISOString().slice(0, 10));
