import type { DocumentDetail, DocumentSettings, RatePeriod } from "@rental/shared";
import PDFDocument from "pdfkit";
import { db } from "../lib/prisma";
import type { TenantContext } from "./context.service";
import { readSettings } from "./document-settings.service";
import { getQuotation } from "./quotation.service";
import { getOrder } from "./rental-order.service";

// The standard PDF fonts cover Latin text only, so money is written with its currency code.

const M = 40;
const WIDTH = 595.28 - M * 2;
const BOTTOM = 841.89 - M - 24;
const INK = "#1d1f23";
const MUTED = "#5d6470";
const LINE = "#d9d9d2";

const units: Record<RatePeriod, string> = {
  HOURLY: "hour",
  DAILY: "day",
  WEEKLY: "week",
  MONTHLY: "month",
};

const address = (place: {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
}) =>
  [place.addressLine1, place.addressLine2, place.city, place.state, place.postalCode]
    .filter(Boolean)
    .join(", ");

function formatters(currency: string, timeZone: string) {
  const number = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  let zone = timeZone;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
  } catch {
    zone = "UTC";
  }
  const time = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  });
  return {
    zone,
    amount: (value: string) => number.format(Number(value)),
    money: (value: string) => `${currency} ${number.format(Number(value))}`,
    date: (value: string) => date.format(new Date(value)),
    time: (value: string) => time.format(new Date(value)),
  };
}

async function render(
  context: TenantContext,
  kind: "quotation" | "order",
  doc: DocumentDetail,
  settings: DocumentSettings,
  timeZone: string,
) {
  const tenantId = context.id;
  const company = await db().tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const branch = await db().branch.findFirstOrThrow({ where: { id: doc.branchId, tenantId } });
  const billing = await db().customerAddress.findFirst({
    where: { tenantId, customerId: doc.customerId, isDefaultBilling: true },
  });
  const format = formatters(company.currency ?? "", timeZone);
  const title = kind === "quotation" ? "QUOTATION" : "RENTAL ORDER";

  const pdf = new PDFDocument({ size: "A4", margin: M, bufferPages: true });
  const chunks: Buffer[] = [];
  pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });

  const text = (
    value: string,
    x: number,
    y: number,
    width: number,
    { bold = false, size = 9, color = INK, align = "left" as "left" | "right" } = {},
  ) => {
    pdf
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(size)
      .fillColor(color);
    pdf.text(value, x, y, { width, align });
    return pdf.y;
  };
  const rule = (y: number) =>
    pdf
      .moveTo(M, y)
      .lineTo(M + WIDTH, y)
      .lineWidth(0.7)
      .strokeColor(LINE)
      .stroke();

  // Company
  let y = M;
  if (settings.logo) {
    try {
      pdf.image(settings.logo, M, M, { fit: [120, 60] });
    } catch {
      // An unreadable image must not stop the document.
    }
  }
  const right = M + 180;
  y = text(company.name, right, y, WIDTH - 180, { bold: true, size: 16, align: "right" });
  for (const line of [
    address(company),
    [company.contactPhone, company.businessEmail, company.website].filter(Boolean).join("  |  "),
    settings.taxRegistrationNumber && `Tax registration: ${settings.taxRegistrationNumber}`,
  ]) {
    if (line) y = text(line, right, y + 2, WIDTH - 180, { color: MUTED, align: "right" });
  }
  y = Math.max(y, settings.logo ? M + 60 : y) + 14;
  rule(y);

  // Who and when
  y = text(title, M, y + 10, WIDTH, { bold: true, size: 14 }) + 8;
  const column = WIDTH / 2 - 10;
  let left = text(kind === "quotation" ? "Quoted to" : "Customer", M, y, column, {
    color: MUTED,
  });
  left = text(doc.customerName, M, left + 2, column, { bold: true, size: 11 });
  for (const line of [
    billing && address(billing),
    doc.customerPhone,
    doc.customerEmail,
    doc.customerCode,
  ]) {
    if (line) left = text(line, M, left + 1, column);
  }

  const facts: [string, string][] = [["Number", doc.number]];
  if (doc.quotationDate) facts.push(["Date", format.date(doc.quotationDate)]);
  else facts.push(["Date", format.date(doc.createdAt)]);
  if (doc.validUntil) facts.push(["Valid until", format.date(doc.validUntil)]);
  facts.push(
    ["Branch", [branch.name, address(branch), branch.phone].filter(Boolean).join(", ")],
    ["Rental from", format.time(doc.startAt)],
    ["Return by", format.time(doc.endAt)],
    ["Time zone", format.zone],
  );
  let factY = y;
  const factX = M + WIDTH / 2 + 10;
  for (const [label, value] of facts) {
    text(label, factX, factY, 70, { color: MUTED });
    factY = text(value, factX + 72, factY, column - 72) + 3;
  }
  y = Math.max(left, factY) + 14;

  // Items
  const widths = [24, 195, 36, 70, 90, 100];
  const heads = ["Sl.", "Equipment", "Qty", "Duration", "Rate", "Amount"];
  const at = (index: number) => M + widths.slice(0, index).reduce((sum, w) => sum + w, 0);
  const cell = (index: number, value: string, top: number, options = {}) =>
    text(value, at(index) + 3, top, widths[index]! - 6, {
      align: index >= 4 || index === 2 ? "right" : "left",
      ...options,
    });
  const tableHead = () => {
    pdf.rect(M, y, WIDTH, 18).fill("#eeeee8");
    heads.forEach((head, index) => cell(index, head, y + 5, { bold: true }));
    y += 24;
  };
  const room = (height: number) => {
    if (y + height <= BOTTOM) return false;
    pdf.addPage();
    y = M;
    return true;
  };

  tableHead();
  doc.items.forEach((item, index) => {
    const details = [
      item.code,
      item.description,
      Number(item.discount) > 0 ? `Less discount ${format.amount(item.discount)}` : null,
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 600);
    pdf.font("Helvetica-Bold").fontSize(9);
    let height = pdf.heightOfString(item.name, { width: widths[1]! - 6 });
    pdf.font("Helvetica").fontSize(8);
    height += pdf.heightOfString(details, { width: widths[1]! - 6 }) + 8;
    if (room(height)) tableHead();
    const top = y;
    cell(0, String(index + 1), top);
    const afterName = cell(1, item.name, top, { bold: true });
    cell(1, details, afterName + 1, { size: 8, color: MUTED });
    cell(2, String(item.quantity), top);
    cell(3, `${item.rateUnits} ${units[item.ratePeriod]}${item.rateUnits === 1 ? "" : "s"}`, top);
    cell(4, `${format.amount(item.rate)}/${units[item.ratePeriod]}`, top);
    cell(5, format.amount(item.amount), top);
    y = top + height;
    rule(y - 4);
  });

  // Totals
  const net = (Number(doc.subtotal) - Number(doc.itemDiscount)).toFixed(2);
  const summary: [string, string, boolean?][] = [["Subtotal", format.money(net)]];
  if (Number(doc.discount) > 0) summary.push(["Discount", `- ${format.money(doc.discount)}`]);
  for (const charge of doc.charges) summary.push([charge.label, format.money(charge.amount)]);
  if (Number(doc.taxRate) > 0 || Number(doc.taxAmount) > 0) {
    summary.push([`${doc.taxName} (${Number(doc.taxRate)}%)`, format.money(doc.taxAmount)]);
  }
  summary.push(
    ["Rental total", format.money(doc.total), true],
    ["Security deposit (refundable)", format.money(doc.securityDeposit)],
    ["Grand total", format.money(doc.grandTotal), true],
  );
  room(summary.length * 16 + 8);
  y += 4;
  for (const [label, value, bold] of summary) {
    const next = text(label, M + WIDTH - 280, y, 160, { bold });
    text(value, M + WIDTH - 118, y, 115, { bold, align: "right" });
    y = next + 4;
  }

  for (const [heading, body] of [
    ["Notes", doc.notes],
    [kind === "order" ? "Rental terms and conditions" : "Terms and conditions", doc.terms],
  ]) {
    if (!body) continue;
    room(40);
    y = text(heading!, M, y + 12, WIDTH, { bold: true, size: 10 });
    // Long terms flow onto further pages by themselves.
    y = text(body, M, y + 3, WIDTH, { color: MUTED });
  }

  // Signatures
  room(80);
  y += 52;
  for (const [x, label] of [
    [M, "Customer signature"],
    [M + WIDTH - 190, `Authorised signatory, ${company.name}`],
  ] as const) {
    pdf
      .moveTo(x, y)
      .lineTo(x + 190, y)
      .strokeColor(INK)
      .lineWidth(0.7)
      .stroke();
    text(label, x, y + 4, 190, { color: MUTED });
  }

  const { count } = pdf.bufferedPageRange();
  for (let page = 0; page < count; page += 1) {
    pdf.switchToPage(page);
    // Writing inside the bottom margin would otherwise start a new page.
    pdf.page.margins.bottom = 0;
    text(`${doc.number}  ·  Page ${page + 1} of ${count}`, M, 841.89 - 30, WIDTH, {
      size: 8,
      color: MUTED,
      align: "right",
    });
  }
  pdf.end();
  return { number: doc.number, file: await finished };
}

export async function quotationPdf(context: TenantContext, id: string, timeZone: string) {
  const doc = await getQuotation(context, id);
  return render(context, "quotation", doc, await readSettings(db(), context.id), timeZone);
}

export async function orderPdf(context: TenantContext, id: string, timeZone: string) {
  const doc = await getOrder(context, id);
  return render(context, "order", doc, await readSettings(db(), context.id), timeZone);
}
