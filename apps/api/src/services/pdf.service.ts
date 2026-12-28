import type { DocumentDetail, RatePeriod } from "@rental/shared";
import PDFDocument from "pdfkit";
import { db } from "../lib/prisma";
import type { TenantContext } from "./context.service";
import { readSettings } from "./document-settings.service";
import { getDispatch } from "./dispatch.service";
import { findOrder } from "./fulfilment.shared";
import { getQuotation } from "./quotation.service";
import { getOrder } from "./rental-order.service";
import { getReturn } from "./return.service";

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

interface Column {
  head: string;
  width: number;
  right?: boolean;
}

interface Row {
  /** One per column. The second column's text is the bold title of the row. */
  cells: string[];
  details?: string;
}

interface Head {
  title: string;
  number: string;
  customerLabel: string;
  customerId: string;
  branchId: string;
  facts: (format: ReturnType<typeof formatters>) => [string, string][];
}

/** An A4 page with the company letterhead, and the pieces documents are built from. */
async function open(context: TenantContext, timeZone: string, head: Head) {
  const tenantId = context.id;
  const settings = await readSettings(db(), tenantId);
  const company = await db().tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const branch = await db().branch.findFirstOrThrow({ where: { id: head.branchId, tenantId } });
  const customer = await db().customer.findFirstOrThrow({
    where: { id: head.customerId, tenantId },
    include: { addresses: { where: { isDefaultBilling: true } } },
  });
  const format = formatters(company.currency ?? "", timeZone);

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
  y = text(head.title, M, y + 10, WIDTH, { bold: true, size: 14 }) + 8;
  const column = WIDTH / 2 - 10;
  let left = text(head.customerLabel, M, y, column, { color: MUTED });
  left = text(customer.name, M, left + 2, column, { bold: true, size: 11 });
  const billing = customer.addresses[0];
  for (const line of [billing && address(billing), customer.phone, customer.email, customer.code]) {
    if (line) left = text(line, M, left + 1, column);
  }
  let factY = y;
  const factX = M + WIDTH / 2 + 10;
  for (const [label, value] of [
    ["Number", head.number],
    ["Branch", [branch.name, address(branch), branch.phone].filter(Boolean).join(", ")],
    ...head.facts(format),
    ["Time zone", format.zone],
  ] as [string, string][]) {
    text(label, factX, factY, 80, { color: MUTED });
    factY = text(value, factX + 82, factY, column - 82) + 3;
  }
  y = Math.max(left, factY) + 14;

  const room = (height: number) => {
    if (y + height <= BOTTOM) return false;
    pdf.addPage();
    y = M;
    return true;
  };

  function table(columns: Column[], rows: Row[]) {
    const at = (index: number) =>
      M + columns.slice(0, index).reduce((sum, item) => sum + item.width, 0);
    const cell = (index: number, value: string, top: number, options = {}) =>
      text(value, at(index) + 3, top, columns[index]!.width - 6, {
        align: columns[index]!.right ? "right" : "left",
        ...options,
      });
    const tableHead = () => {
      pdf.rect(M, y, WIDTH, 18).fill("#eeeee8");
      columns.forEach((item, index) => cell(index, item.head, y + 5, { bold: true }));
      y += 24;
    };
    tableHead();
    for (const { cells, details = "" } of rows) {
      const width = columns[1]!.width - 6;
      pdf.font("Helvetica-Bold").fontSize(9);
      let height = pdf.heightOfString(cells[1]!, { width });
      pdf.font("Helvetica").fontSize(8);
      height += details ? pdf.heightOfString(details, { width }) : 0;
      pdf.fontSize(9);
      cells.forEach((value, index) => {
        if (index !== 1) {
          const own = pdf.heightOfString(value, { width: columns[index]!.width - 6 });
          height = Math.max(height, own);
        }
      });
      height += 8;
      if (room(height)) tableHead();
      const top = y;
      cells.forEach((value, index) => {
        const after = cell(index, value, top, { bold: index === 1 });
        if (index === 1 && details) cell(1, details, after + 1, { size: 8, color: MUTED });
      });
      y = top + height;
      rule(y - 4);
    }
  }

  function summary(rows: [string, string, boolean?][]) {
    room(rows.length * 16 + 8);
    y += 4;
    for (const [label, value, bold] of rows) {
      const next = text(label, M + WIDTH - 280, y, 160, { bold });
      text(value, M + WIDTH - 118, y, 115, { bold, align: "right" });
      y = next + 4;
    }
  }

  function section(heading: string, body: string | null) {
    if (!body) return;
    room(40);
    y = text(heading, M, y + 12, WIDTH, { bold: true, size: 10 });
    // Long text flows onto further pages by itself.
    y = text(body, M, y + 3, WIDTH, { color: MUTED });
  }

  /** Signature lines, then page numbers. Resolves with the finished file. */
  function sign(labels: [string, string]) {
    room(80);
    y += 52;
    [M, M + WIDTH - 190].forEach((x, index) => {
      pdf
        .moveTo(x, y)
        .lineTo(x + 190, y)
        .strokeColor(INK)
        .lineWidth(0.7)
        .stroke();
      text(labels[index]!, x, y + 4, 190, { color: MUTED });
    });
    const { count } = pdf.bufferedPageRange();
    for (let page = 0; page < count; page += 1) {
      pdf.switchToPage(page);
      // Writing inside the bottom margin would otherwise start a new page.
      pdf.page.margins.bottom = 0;
      text(`${head.number}  ·  Page ${page + 1} of ${count}`, M, 841.89 - 30, WIDTH, {
        size: 8,
        color: MUTED,
        align: "right",
      });
    }
    pdf.end();
    return finished.then((file) => ({ number: head.number, file }));
  }

  return { company, settings, format, table, summary, section, sign };
}

async function priced(
  context: TenantContext,
  kind: "quotation" | "order",
  doc: DocumentDetail,
  timeZone: string,
) {
  const page = await open(context, timeZone, {
    title: kind === "quotation" ? "QUOTATION" : "RENTAL ORDER",
    number: doc.number,
    customerLabel: kind === "quotation" ? "Quoted to" : "Customer",
    customerId: doc.customerId,
    branchId: doc.branchId,
    facts: (format) => [
      ["Date", format.date(doc.quotationDate ?? doc.createdAt)],
      ...(doc.validUntil
        ? ([["Valid until", format.date(doc.validUntil)]] as [string, string][])
        : []),
      ["Rental from", format.time(doc.startAt)],
      ["Return by", format.time(doc.endAt)],
    ],
  });
  const { format } = page;

  page.table(
    [
      { head: "Sl.", width: 24 },
      { head: "Equipment", width: 195 },
      { head: "Qty", width: 36, right: true },
      { head: "Duration", width: 70 },
      { head: "Rate", width: 90, right: true },
      { head: "Amount", width: 100, right: true },
    ],
    doc.items.map((item, index) => ({
      cells: [
        String(index + 1),
        item.name,
        String(item.quantity),
        `${item.rateUnits} ${units[item.ratePeriod]}${item.rateUnits === 1 ? "" : "s"}`,
        `${format.amount(item.rate)}/${units[item.ratePeriod]}`,
        format.amount(item.amount),
      ],
      details: [
        item.code,
        item.description,
        Number(item.discount) > 0 ? `Less discount ${format.amount(item.discount)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 600),
    })),
  );

  const net = (Number(doc.subtotal) - Number(doc.itemDiscount)).toFixed(2);
  const rows: [string, string, boolean?][] = [["Subtotal", format.money(net)]];
  if (Number(doc.discount) > 0) rows.push(["Discount", `- ${format.money(doc.discount)}`]);
  for (const charge of doc.charges) rows.push([charge.label, format.money(charge.amount)]);
  if (Number(doc.taxRate) > 0 || Number(doc.taxAmount) > 0) {
    rows.push([`${doc.taxName} (${Number(doc.taxRate)}%)`, format.money(doc.taxAmount)]);
  }
  rows.push(
    ["Rental total", format.money(doc.total), true],
    ["Security deposit (refundable)", format.money(doc.securityDeposit)],
    ["Grand total", format.money(doc.grandTotal), true],
  );
  page.summary(rows);
  page.section("Notes", doc.notes);
  page.section(
    kind === "order" ? "Rental terms and conditions" : "Terms and conditions",
    doc.terms,
  );
  return page.sign(["Customer signature", `Authorised signatory, ${page.company.name}`]);
}

export async function quotationPdf(context: TenantContext, id: string, timeZone: string) {
  return priced(context, "quotation", await getQuotation(context, id), timeZone);
}

export async function orderPdf(context: TenantContext, id: string, timeZone: string) {
  return priced(context, "order", await getOrder(context, id), timeZone);
}

const unitNames = (list: { assetNumber: string; serialNumber: string | null }[]) =>
  list.map((item) => [item.assetNumber, item.serialNumber].filter(Boolean).join(" / ")).join(", ");

export async function dispatchPdf(context: TenantContext, id: string, timeZone: string) {
  const doc = await getDispatch(context, id);
  const order = await findOrder(db(), context.id, doc.orderId);
  const page = await open(context, timeZone, {
    title: "DELIVERY NOTE",
    number: doc.number,
    customerLabel: "Delivered to",
    customerId: order.customerId,
    branchId: order.branchId,
    facts: (format) => [
      ["Rental order", doc.orderNumber],
      ["Dispatched", format.time(doc.date)],
      ["Return by", format.time(order.endAt.toISOString())],
    ],
  });

  page.table(
    [
      { head: "Sl.", width: 24 },
      { head: "Equipment", width: 190 },
      { head: "Asset / serial", width: 100 },
      { head: "Qty", width: 32, right: true },
      { head: "Condition", width: 70 },
      { head: "Remarks", width: 99 },
    ],
    doc.items.map((item, index) => ({
      cells: [
        String(index + 1),
        item.name,
        unitNames(item.units) || "-",
        String(item.quantity),
        item.condition,
        item.remarks ?? "",
      ],
      details: [item.code, item.accessories && `With: ${item.accessories}`]
        .filter(Boolean)
        .join(" · "),
    })),
  );
  page.section("Delivery instructions", doc.deliveryInstructions);
  page.section("Notes", doc.notes);
  page.section("Terms and conditions", order.terms);
  return page.sign([
    `Prepared by ${doc.preparedBy} · handed over by ${doc.dispatchedBy}`,
    `Received by ${doc.receivedBy ?? "(customer)"}`,
  ]);
}

const conditions = {
  GOOD: "Good",
  DAMAGED: "Damaged",
  MISSING_PARTS: "Missing parts",
  MAINTENANCE: "Needs maintenance",
  MISSING: "Not returned",
};

export async function returnPdf(context: TenantContext, id: string, timeZone: string) {
  const doc = await getReturn(context, id);
  const order = await findOrder(db(), context.id, doc.orderId);
  const page = await open(context, timeZone, {
    title: "RETURN NOTE",
    number: doc.number,
    customerLabel: "Returned by",
    customerId: order.customerId,
    branchId: order.branchId,
    facts: (format) => [
      ["Rental order", doc.orderNumber],
      ["Returned", format.time(doc.date)],
    ],
  });

  page.table(
    [
      { head: "Sl.", width: 24 },
      { head: "Equipment", width: 165 },
      { head: "Dispatched", width: 56, right: true },
      { head: "Earlier", width: 44, right: true },
      { head: "Now", width: 36, right: true },
      { head: "Out", width: 34, right: true },
      { head: "Condition", width: 156 },
    ],
    doc.items.map((item, index) => ({
      cells: [
        String(index + 1),
        item.name,
        String(item.dispatchedQuantity),
        String(item.previouslyReturned),
        String(item.quantity),
        String(item.outstanding),
        item.results
          .map((result) =>
            [
              result.unit?.assetNumber,
              `${result.quantity} ${conditions[result.condition].toLowerCase()}`,
              result.remarks,
              result.missingAccessories && `missing: ${result.missingAccessories}`,
            ]
              .filter(Boolean)
              .join(" · "),
          )
          .join("\n") || "Awaiting inspection",
      ],
      details: [item.code, unitNames(item.units)].filter(Boolean).join(" · "),
    })),
  );
  page.section("Notes", doc.notes);
  page.section(
    "Received and inspected",
    `Received by ${doc.receivedBy}. ${doc.inspectedBy ? `Inspected by ${doc.inspectedBy}.` : "Not yet inspected."}`,
  );
  return page.sign([
    `Received by, ${page.company.name}`,
    `Customer acknowledgement${doc.returnedBy ? `, ${doc.returnedBy}` : ""}`,
  ]);
}
