/**
 * Fills one existing company with demo data:  npm run db:seed:demo --workspace @rental/api
 *
 * It creates no user or company, deletes nothing, and leaves existing records alone. Everything
 * goes through the same validation and services as the API, so stock, availability and status
 * rules hold. Each record it makes is recognised on the next run (by code, name or a
 * `[demo:…]` tag in its remarks), so running it again adds nothing and finishes any step a
 * failed run left undone.
 */
import {
  categorySchema,
  createBookingSchema,
  createOrderSchema,
  customerSchema,
  dispatchSchema,
  equipmentSchema,
  inspectSchema,
  maintenanceSchema,
  quotationSchema,
  returnSchema,
  type ReturnCondition,
} from "@rental/shared";
import { env } from "../config/env";
import { db } from "../lib/prisma";
import { changeStatus, createBooking } from "../services/booking.service";
import { createCustomer } from "../services/customer.service";
import type { TenantContext } from "../services/context.service";
import {
  acknowledge,
  createDispatch,
  getFulfilment,
  markReady,
} from "../services/dispatch.service";
import { createCategory } from "../services/category.service";
import { createEquipment } from "../services/equipment.service";
import { createMaintenance, setMaintenanceStatus } from "../services/maintenance.service";
import { changeQuotationStatus, createQuotation, expireDue } from "../services/quotation.service";
import { convertQuotation, createOrder } from "../services/rental-order.service";
import { createReturn, getReturn, inspectReturn } from "../services/return.service";
import { categories, clients, equipment } from "./seed-demo.data";

const OWNER_EMAIL = "test@gmail.com";

const created: Record<string, number> = {};
const count = (what: string, by = 1) => (created[what] = (created[what] ?? 0) + by);

const tag = (key: string) => `[demo:${key}]`;

/** `days` from today at `hour`, local time. */
function at(days: number, hour = 9) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  // A hand-over dated "today" must not be in the future.
  if (days === 0 && date.getTime() > Date.now()) return new Date(Date.now() - 60_000).toISOString();
  return date.toISOString();
}
const day = (days: number) => at(days, 12).slice(0, 10);

async function resolveContext(): Promise<TenantContext> {
  const memberships = await db().tenantMembership.findMany({
    where: { status: "ACTIVE", tenant: { status: "ACTIVE" }, user: { email: OWNER_EMAIL } },
    include: {
      tenant: true,
      roles: {
        where: { branchId: null },
        include: { role: { include: { permissions: { include: { permission: true } } } } },
      },
    },
  });
  const [membership, ...others] = memberships;
  if (!membership || others.length) {
    throw new Error(`Expected exactly one active company for ${OWNER_EMAIL}`);
  }
  return {
    id: membership.tenant.id,
    name: membership.tenant.name,
    slug: membership.tenant.slug,
    membershipId: membership.id,
    role: (membership.roles[0]?.role.key as TenantContext["role"]) ?? null,
    permissions: membership.roles.flatMap((grant) =>
      grant.role.permissions.map(
        (row) => row.permission.key as TenantContext["permissions"][number],
      ),
    ),
  };
}

// ---- Catalogue and customers -------------------------------------------------------------

const equipmentIds = new Map<string, string>();
const customerIds = new Map<string, string>();

async function seedCatalogue(context: TenantContext, branchId: string) {
  const tenantId = context.id;
  const categoryIds = new Map<string, string>();
  for (const [code, name] of categories) {
    const existing = await db().equipmentCategory.findFirst({
      where: { tenantId, OR: [{ code }, { name: { equals: name, mode: "insensitive" } }] },
    });
    if (existing) categoryIds.set(code, existing.id);
    else {
      const row = await createCategory(context, categorySchema.parse({ code, name }));
      categoryIds.set(code, row.id);
      count("categories");
    }
  }

  for (const [index, entry] of equipment.entries()) {
    const existing = await db().equipment.findFirst({ where: { tenantId, code: entry.code } });
    if (existing) {
      equipmentIds.set(entry.code, existing.id);
      continue;
    }
    const serialized = entry.units !== undefined;
    const row = await createEquipment(
      context,
      equipmentSchema.parse({
        code: entry.code,
        name: entry.name,
        categoryId: categoryIds.get(entry.category),
        description: entry.description,
        brand: entry.brand,
        model: entry.model,
        manufacturer: entry.brand,
        unitOfMeasure: "unit",
        rentalRate: String(entry.rate),
        ratePeriod: entry.period,
        securityDeposit: String(entry.deposit),
        purchaseCost: String(entry.cost),
        replacementValue: String(Math.round(entry.cost * 1.1)),
        minStockLevel: String(entry.minStock ?? 1),
        trackingType: serialized ? "SERIALIZED" : "BULK",
        units: serialized
          ? Array.from({ length: entry.units! }, (_, unit) => ({
              assetNumber: `${entry.code}-${String(unit + 1).padStart(2, "0")}`,
              serialNumber: `SN${String(index + 1).padStart(2, "0")}${2024 + (unit % 2)}${String(unit + 1).padStart(3, "0")}`,
              branchId,
              purchaseDate: `${2023 + (index % 3)}-0${1 + (unit % 8)}-15`,
              purchaseCost: String(entry.cost),
            }))
          : undefined,
        initialStock: serialized ? undefined : [{ branchId, quantity: entry.stock }],
      }),
    );
    equipmentIds.set(entry.code, row.id);
    count("equipment");
    count("units", entry.units ?? 0);
  }
}

async function seedCustomers(context: TenantContext) {
  const tenantId = context.id;
  for (const [index, client] of clients.entries()) {
    const key = `C${index + 1}`;
    // A customer of this name entered by hand is used as it is.
    const existing = await db().customer.findFirst({
      where: {
        tenantId,
        OR: [
          { internalRemarks: { contains: tag(key) } },
          { name: { equals: client.name, mode: "insensitive" } },
        ],
      },
    });
    if (existing) {
      customerIds.set(client.name, existing.id);
      continue;
    }
    const number = String(index + 1).padStart(3, "0");
    const address = {
      addressLine1: `${12 + index * 3}, Industrial Estate Road`,
      city: client.city,
      state: client.state,
      country: "IN",
      postalCode: client.postalCode,
    };
    const slug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const row = await createCustomer(
      context,
      customerSchema.parse({
        type: client.individual ? "INDIVIDUAL" : "BUSINESS",
        name: client.name,
        contactPerson: client.contact,
        email: `${slug}@example.com`,
        phone: `+91 90000 00${number}`,
        taxNumber: client.individual ? "" : `32AAAAA0${number}A1Z5`,
        industry: client.individual ? "Contracting" : "Construction",
        notes: client.individual
          ? "Independent building contractor. Demo record."
          : "Construction business account. Demo record.",
        internalRemarks: tag(key),
        addresses: [
          { ...address, type: "BILLING", isDefaultBilling: true },
          {
            ...address,
            type: "DELIVERY",
            addressLine1: `Site store, Plot ${index + 4}, ${client.city} project`,
            isDefaultDelivery: true,
          },
        ],
      }),
    );
    customerIds.set(client.name, row.id);
    count("customers");
  }
}

// ---- Bookings ----------------------------------------------------------------------------

type Lines = [code: string, quantity: number][];

interface Plan {
  key: string;
  client: string;
  from: number;
  to: number;
  lines: Lines;
  purpose: string;
}

const items = (lines: Lines) =>
  lines.map(([code, quantity]) => ({ equipmentId: equipmentIds.get(code)!, quantity }));

const deposit = (lines: Lines) =>
  String(
    lines.reduce(
      (sum, [code, quantity]) =>
        sum + equipment.find((entry) => entry.code === code)!.deposit * quantity,
      0,
    ),
  );

async function booking(
  context: TenantContext,
  branchId: string,
  plan: Plan,
  intent: "DRAFT" | "HOLD" | "CONFIRM",
) {
  const existing = await db().booking.findFirst({
    where: { tenantId: context.id, internalRemarks: { contains: tag(plan.key) } },
    include: { order: true },
  });
  if (existing) return existing;
  const row = await createBooking(
    context,
    createBookingSchema.parse({
      customerId: customerIds.get(plan.client),
      branchId,
      startAt: at(plan.from),
      endAt: at(plan.to, 18),
      notes: plan.purpose,
      internalRemarks: tag(plan.key),
      items: items(plan.lines),
      intent,
    }),
  );
  count("bookings");
  return db().booking.findFirstOrThrow({
    where: { id: row.id, tenantId: context.id },
    include: { order: true },
  });
}

// ---- Orders, dispatch and returns --------------------------------------------------------

async function orderFromBooking(context: TenantContext, branchId: string, plan: Plan) {
  const row = await booking(context, branchId, plan, "CONFIRM");
  if (row.order) return row.order.id;
  const order = await createOrder(
    context,
    createOrderSchema.parse({ bookingId: row.id, securityDeposit: deposit(plan.lines) }),
  );
  count("orders");
  return order.id;
}

/** Hands over `lines` of an order, once. */
async function dispatch(
  context: TenantContext,
  orderId: string,
  key: string,
  days: number,
  lines: Lines,
) {
  const existing = await db().dispatch.findFirst({
    where: { tenantId: context.id, orderId, internalRemarks: { contains: tag(key) } },
  });
  if (existing) return existing.id;
  const fulfilment = await getFulfilment(context, orderId);
  const row = await createDispatch(
    context,
    dispatchSchema.parse({
      orderId,
      dispatchedAt: at(days),
      dispatchedBy: "Yard supervisor",
      receivedBy: "Site engineer",
      notes: "Checked and loaded at the yard.",
      internalRemarks: tag(key),
      deliveryInstructions: "Deliver to the site store between 9 am and 5 pm.",
      items: lines.map(([code, quantity]) => {
        const equipmentId = equipmentIds.get(code)!;
        const line = fulfilment.items.find((entry) => entry.equipmentId === equipmentId)!;
        return {
          equipmentId,
          quantity,
          unitIds:
            line.trackingType === "SERIALIZED"
              ? line.availableUnits.slice(0, quantity).map((unit) => unit.id)
              : undefined,
          condition: "Good, tested before dispatch",
          accessories: "Standard accessories",
          verified: true,
        };
      }),
    }),
  );
  count("dispatches");
  return row.id;
}

/** How one line came back: a condition per quantity, in order. */
type Outcome = [condition: ReturnCondition, quantity: number, remarks?: string, repair?: string];

/**
 * Receives goods back and, unless `outcomes` is left out, inspects them. A line's outcome
 * quantities add up to the quantity returned.
 */
async function giveBack(
  context: TenantContext,
  orderId: string,
  key: string,
  days: number,
  lines: Lines,
  outcomes?: Record<string, Outcome[]>,
) {
  let found = await db().equipmentReturn.findFirst({
    where: { tenantId: context.id, orderId, notes: { contains: tag(key) } },
  });
  if (!found) {
    const fulfilment = await getFulfilment(context, orderId);
    const row = await createReturn(
      context,
      returnSchema.parse({
        orderId,
        returnedAt: at(days, 16),
        returnedBy: "Customer site team",
        notes: `Collected from site. ${tag(key)}`,
        items: lines.map(([code, quantity]) => {
          const equipmentId = equipmentIds.get(code)!;
          const line = fulfilment.items.find((entry) => entry.equipmentId === equipmentId)!;
          return {
            equipmentId,
            quantity,
            unitIds: line.outUnits.length
              ? line.outUnits.slice(0, quantity).map((unit) => unit.id)
              : undefined,
          };
        }),
      }),
    );
    count("returns");
    found = await db().equipmentReturn.findFirstOrThrow({
      where: { id: row.id, tenantId: context.id },
    });
  }
  if (!outcomes || found.status !== "RECEIVED") return;

  const detail = await getReturn(context, found.id);
  await inspectReturn(
    context,
    found.id,
    inspectSchema.parse({
      items: detail.items.map((line) => {
        const code = [...equipmentIds].find(([, id]) => id === line.equipmentId)![0];
        const units = [...line.units];
        return {
          returnItemId: line.id,
          results: outcomes[code]!.flatMap(([condition, quantity, remarks, repair]) => {
            const result = {
              condition,
              remarks,
              repairCost: repair,
              potentialCharge: condition === "DAMAGED" ? repair : undefined,
              missingAccessories:
                condition === "MISSING_PARTS" ? "Rubber feet and rope" : undefined,
            };
            // Serialized equipment is judged unit by unit.
            return line.trackingType === "SERIALIZED"
              ? units
                  .splice(0, quantity)
                  .map((unit) => ({ ...result, quantity: 1, unitId: unit.id }))
              : [{ ...result, quantity }];
          }),
        };
      }),
    }),
  );
}

async function seedRentals(context: TenantContext, branchId: string) {
  // 1. Out and back in good order: completed.
  let lines: Lines = [
    ["EXC-HYD", 1],
    ["TLS-WPM", 2],
  ];
  let order = await orderFromBooking(context, branchId, {
    key: "B01",
    client: "Skyline Builders",
    from: -12,
    to: 1,
    lines,
    purpose: "Excavator rental for a residential construction project.",
  });
  await dispatch(context, order, "D01", -12, lines);
  await giveBack(context, order, "R01", -2, lines, {
    "EXC-HYD": [["GOOD", 1]],
    "TLS-WPM": [["GOOD", 2]],
  });

  // 2. Back with damage and items needing maintenance.
  lines = [
    ["CON-MIX", 2],
    ["CON-VIB", 4],
    ["CON-PMP", 1],
  ];
  order = await orderFromBooking(context, branchId, {
    key: "B02",
    client: "Apex Civil Contractors",
    from: -10,
    to: 1,
    lines,
    purpose: "Concrete equipment for a commercial project.",
  });
  await dispatch(context, order, "D02", -10, lines);
  await giveBack(context, order, "R02", -3, lines, {
    "CON-MIX": [["GOOD", 2]],
    "CON-VIB": [
      ["GOOD", 2],
      ["DAMAGED", 1, "Flexible shaft cracked", "1800"],
      ["MAINTENANCE", 1, "Motor overheating", "900"],
    ],
    "CON-PMP": [["DAMAGED", 1, "Hopper grate bent", "14500"]],
  });

  // 3. Partly returned.
  lines = [
    ["SCF-STL", 30],
    ["SCF-LAD", 4],
  ];
  order = await orderFromBooking(context, branchId, {
    key: "B03",
    client: "Greenfield Constructions",
    from: -20,
    to: 10,
    lines,
    purpose: "Scaffolding rental for a building project.",
  });
  await dispatch(context, order, "D03", -20, lines);
  await giveBack(
    context,
    order,
    "R03",
    -4,
    [
      ["SCF-STL", 18],
      ["SCF-LAD", 4],
    ],
    {
      "SCF-STL": [["GOOD", 18]],
      "SCF-LAD": [
        ["GOOD", 3],
        ["MISSING_PARTS", 1, "Stay rope and feet missing", "650"],
      ],
    },
  );

  // 4. One item missing.
  lines = [
    ["TLS-DEM", 4],
    ["TLS-RHD", 3],
  ];
  order = await orderFromBooking(context, branchId, {
    key: "B04",
    client: "Prime Infrastructure",
    from: -9,
    to: 2,
    lines,
    purpose: "Demolition tools for a site clearance.",
  });
  await dispatch(context, order, "D04", -9, lines);
  await giveBack(context, order, "R04", -1, lines, {
    "TLS-DEM": [
      ["GOOD", 3],
      ["MISSING", 1, "Customer could not locate it on site"],
    ],
    "TLS-RHD": [["GOOD", 3]],
  });

  // 5. Partly dispatched: the roller is still to go.
  lines = [
    ["CMP-PLT", 4],
    ["CMP-RLR", 1],
    ["CMP-RAM", 2],
  ];
  order = await orderFromBooking(context, branchId, {
    key: "B05",
    client: "Southern Roads & Infrastructure",
    from: -3,
    to: 12,
    lines,
    purpose: "Compactors for road construction.",
  });
  await dispatch(context, order, "D05", -3, [
    ["CMP-PLT", 2],
    ["CMP-RAM", 2],
  ]);

  // 6. Fully dispatched and acknowledged, still on site.
  lines = [
    ["SCF-ALU", 2],
    ["MHE-HST", 1],
  ];
  order = await orderFromBooking(context, branchId, {
    key: "B07",
    client: "Metro Build Solutions",
    from: -2,
    to: 14,
    lines,
    purpose: "Material hoist and access towers for a construction project.",
  });
  const delivery = await dispatch(context, order, "D07", -2, lines);
  const handed = await db().dispatch.findFirstOrThrow({
    where: { id: delivery, tenantId: context.id },
  });
  if (handed.status === "DISPATCHED") await acknowledge(context, delivery, "Site engineer");
}

// ---- Bookings without orders -------------------------------------------------------------

const openBookings: (Plan & {
  intent: "DRAFT" | "HOLD" | "CONFIRM";
  then?: "cancel" | "complete";
})[] = [
  {
    key: "B08",
    client: "Horizon Developers",
    from: 3,
    to: 10,
    lines: [["EXC-MINI", 1]],
    purpose: "Mini excavator for drainage trenches.",
    intent: "HOLD",
  },
  {
    key: "B09",
    client: "Royal Construction Works",
    from: 7,
    to: 21,
    lines: [["SCF-SCI", 1]],
    purpose: "Scissor lift for ceiling works.",
    intent: "HOLD",
  },
  {
    key: "B10",
    client: "Stonebridge Projects",
    from: 15,
    to: 20,
    lines: [
      ["BHL-3DX", 1],
      ["WHL-432", 1],
    ],
    purpose: "Earthworks for a warehouse plot.",
    intent: "DRAFT",
  },
  {
    key: "B11",
    client: "BluePeak Builders",
    from: 6,
    to: 9,
    lines: [["AIR-185", 1]],
    purpose: "Compressor for rock breaking. Called off by the customer.",
    intent: "HOLD",
    then: "cancel",
  },
  {
    key: "B12",
    client: "Ramesh Babu",
    from: -4,
    to: 1,
    lines: [["LFT-CHN", 3]],
    purpose: "Chain blocks for steel erection.",
    intent: "CONFIRM",
    then: "complete",
  },
  {
    key: "B13",
    client: "Vertex Engineering & Constructions",
    from: 4,
    to: 12,
    lines: [
      ["WHL-SKID", 1],
      ["ERT-DOZ", 1],
    ],
    purpose: "Site levelling.",
    intent: "CONFIRM",
  },
];

async function seedBookings(context: TenantContext, branchId: string) {
  for (const plan of openBookings) {
    const row = await booking(context, branchId, plan, plan.intent);
    if (plan.then === "cancel" && row.status === "PENDING") {
      await changeStatus(context, row.id, "cancel");
    }
    if (plan.then === "complete" && row.status === "CONFIRMED") {
      await changeStatus(context, row.id, "complete");
    }
  }
}

// ---- Quotations --------------------------------------------------------------------------

type Target = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "CONVERTED";

interface Quote extends Plan {
  target: Target;
  /** The tag of the booking being quoted. */
  bookingKey?: string;
  discount?: string;
  transport?: string;
}

const quotations: Quote[] = [
  {
    key: "Q01",
    target: "DRAFT",
    client: "Urban Habitat Developers",
    from: 10,
    to: 17,
    lines: [
      ["WHL-432", 1],
      ["WHL-SKID", 1],
    ],
    purpose: "Loaders for a housing block.",
  },
  {
    key: "Q02",
    target: "DRAFT",
    bookingKey: "B10",
    client: "Stonebridge Projects",
    from: 15,
    to: 20,
    lines: [
      ["BHL-3DX", 1],
      ["WHL-432", 1],
    ],
    purpose: "Earthworks for a warehouse plot.",
    transport: "6000",
  },
  {
    key: "Q03",
    target: "SENT",
    bookingKey: "B08",
    client: "Horizon Developers",
    from: 3,
    to: 10,
    lines: [["EXC-MINI", 1]],
    purpose: "Mini excavator for drainage trenches.",
    transport: "3500",
  },
  {
    key: "Q04",
    target: "SENT",
    client: "Pioneer Civil Works",
    from: 8,
    to: 29,
    lines: [
      ["LFT-WCH", 2],
      ["MHE-PLT", 3],
    ],
    purpose: "Lifting and handling kit.",
    discount: "500",
  },
  {
    key: "Q05",
    target: "ACCEPTED",
    client: "Landmark Construction Group",
    from: 9,
    to: 16,
    lines: [
      ["GEN-025", 1],
      ["GEN-050", 1],
    ],
    purpose: "Backup power for a mall fit-out.",
    discount: "2000",
    transport: "4000",
  },
  {
    key: "Q06",
    target: "REJECTED",
    client: "Elite Building Contractors",
    from: 12,
    to: 18,
    lines: [["ERT-DOZ", 1]],
    purpose: "Dozer for land clearing.",
    transport: "12000",
  },
  {
    key: "Q07",
    target: "REJECTED",
    client: "Shaji Varkey",
    from: 5,
    to: 8,
    lines: [
      ["CON-TRW", 1],
      ["CON-CUT", 1],
    ],
    purpose: "Floor finishing.",
  },
  {
    key: "Q08",
    target: "EXPIRED",
    client: "NorthStar Developers",
    from: 14,
    to: 44,
    lines: [["SCF-STL", 20]],
    purpose: "Scaffolding for facade work.",
    discount: "750",
  },
  {
    key: "Q09",
    target: "CONVERTED",
    bookingKey: "B06",
    client: "BuildCraft Engineering",
    from: -5,
    to: 9,
    lines: [
      ["GEN-100", 1],
      ["GEN-WLD", 2],
    ],
    purpose: "Generator rental for a construction site.",
    discount: "3000",
    transport: "5000",
  },
  {
    key: "Q10",
    target: "CONVERTED",
    client: "Coastal Infrastructure Projects",
    from: 5,
    to: 33,
    lines: [
      ["MHE-HST", 1],
      ["TLS-RBC", 2],
    ],
    purpose: "Hoist and bar cutting for a jetty project.",
    transport: "2500",
  },
];

async function quotation(context: TenantContext, branchId: string, quote: Quote) {
  const tenantId = context.id;
  const existing = await db().quotation.findFirst({
    where: { tenantId, notes: { contains: tag(quote.key) } },
    include: { order: true },
  });
  if (existing) return existing;

  // A quotation of a booking repeats that booking's period.
  const source = quote.bookingKey
    ? await db().booking.findFirstOrThrow({
        where: { tenantId, internalRemarks: { contains: tag(quote.bookingKey) } },
      })
    : null;
  const expired = quote.target === "EXPIRED";
  const row = await createQuotation(
    context,
    quotationSchema.parse({
      bookingId: source?.id,
      customerId: customerIds.get(quote.client),
      branchId,
      quotationDate: day(expired ? -20 : -1),
      validUntil: day(15),
      startAt: source?.startAt.toISOString() ?? at(quote.from),
      endAt: source?.endAt.toISOString() ?? at(quote.to, 18),
      items: quote.lines.map(([code, quantity]) => {
        const entry = equipment.find((candidate) => candidate.code === code)!;
        return {
          equipmentId: equipmentIds.get(code),
          quantity,
          rate: String(entry.rate),
          ratePeriod: entry.period,
          discount: "0",
        };
      }),
      charges: quote.transport ? [{ label: "Transport", amount: quote.transport }] : [],
      discount: quote.discount ?? "0",
      securityDeposit: deposit(quote.lines),
      notes: `${quote.purpose} ${tag(quote.key)}`,
    }),
  );
  count("quotations");
  return db().quotation.findFirstOrThrow({
    where: { id: row.id, tenantId },
    include: { order: true },
  });
}

async function seedQuotations(context: TenantContext, branchId: string) {
  const tenantId = context.id;
  // The booking Q09 quotes, held until the quotation is accepted.
  await booking(context, branchId, { ...quotations[8]!, key: "B06" }, "HOLD");

  for (const quote of quotations) {
    const row = await quotation(context, branchId, quote);
    let status = row.status;
    if (status === "DRAFT" && quote.target !== "DRAFT") {
      status = (await changeQuotationStatus(context, row.id, "send")).status;
    }
    if (status === "SENT" && (quote.target === "ACCEPTED" || quote.target === "CONVERTED")) {
      status = (await changeQuotationStatus(context, row.id, "accept")).status;
    }
    if (status === "SENT" && quote.target === "REJECTED") {
      await changeQuotationStatus(context, row.id, "reject");
    }
    if (status === "SENT" && quote.target === "EXPIRED") {
      // The one direct write: a quotation cannot be sent already lapsed, so its validity is
      // moved into the past and the normal expiry then applies.
      await db().quotation.update({
        where: { tenantId_id: { tenantId, id: row.id } },
        data: { validUntil: new Date(day(-5)) },
      });
      await expireDue(tenantId);
    }
    if (status === "ACCEPTED" && quote.target === "CONVERTED" && !row.order) {
      await convertQuotation(context, row.id);
      count("orders");
    }
  }

  const orderOf = async (key: string) =>
    await db().rentalOrder.findFirstOrThrow({
      where: { tenantId, quotation: { notes: { contains: tag(key) } } },
    });

  // 7. From Q09: all out, one welding machine back and waiting to be inspected.
  const running = await orderOf("Q09");
  const lines: Lines = [
    ["GEN-100", 1],
    ["GEN-WLD", 2],
  ];
  await dispatch(context, running.id, "D06", -5, lines);
  await giveBack(context, running.id, "R06", -1, [["GEN-WLD", 1]]);

  // 8. From Q10: ready to go out.
  const waiting = await orderOf("Q10");
  if (waiting.status === "CONFIRMED") await markReady(context, waiting.id);
}

// ---- Workshop ----------------------------------------------------------------------------

async function seedMaintenance(context: TenantContext, branchId: string) {
  const jobs = [
    {
      key: "M01",
      code: "EXC-HYD",
      unit: "EXC-HYD-03",
      type: "SERVICE",
      description: "500-hour service",
      cost: "12500",
      done: false,
    },
    {
      key: "M02",
      code: "GEN-050",
      unit: "GEN-050-02",
      type: "SERVICE",
      description: "Oil and filter change",
      cost: "4800",
      done: true,
    },
    {
      key: "M03",
      code: "TLS-WPM",
      unit: "",
      type: "INSPECTION",
      description: "Impeller check",
      cost: "",
      done: false,
    },
  ] as const;
  for (const job of jobs) {
    let row = await db().maintenance.findFirst({
      where: { tenantId: context.id, notes: { contains: tag(job.key) } },
    });
    if (!row) {
      const unit = job.unit
        ? await db().equipmentUnit.findFirst({
            where: { tenantId: context.id, assetNumber: job.unit, status: "AVAILABLE" },
          })
        : null;
      // Somebody else is using that unit: leave it be.
      if (job.unit && !unit) continue;
      const made = await createMaintenance(
        context,
        maintenanceSchema.parse({
          equipmentId: equipmentIds.get(job.code),
          unitId: unit?.id,
          branchId,
          quantity: 1,
          type: job.type,
          status: job.key === "M01" ? "IN_PROGRESS" : "PENDING",
          reportedDate: day(job.done ? -6 : -1),
          description: job.description,
          notes: tag(job.key),
          cost: job.cost,
        }),
      );
      count("maintenance");
      row = await db().maintenance.findFirstOrThrow({ where: { id: made.id } });
    }
    if (job.done && row.status === "PENDING") {
      await setMaintenanceStatus(context, row.id, { status: "COMPLETED" });
    }
  }
}

// ---- Report ------------------------------------------------------------------------------

/** What the company now holds, and whether the stock figures agree with the orders. */
async function verify({ id: tenantId }: TenantContext) {
  const where = { tenantId };
  const totals = {
    categories: await db().equipmentCategory.count({ where }),
    equipment: await db().equipment.count({ where }),
    units: await db().equipmentUnit.count({ where }),
    customers: await db().customer.count({ where }),
    bookings: await db().booking.count({ where }),
    quotations: await db().quotation.count({ where }),
    orders: await db().rentalOrder.count({ where }),
    dispatches: await db().dispatch.count({ where }),
    returns: await db().equipmentReturn.count({ where }),
    inspections: await db().returnInspection.count({ where }),
    maintenance: await db().maintenance.count({ where }),
  };
  const statuses = {
    bookings: await db().booking.groupBy({ by: ["status"], where, _count: true }),
    quotations: await db().quotation.groupBy({ by: ["status"], where, _count: true }),
    orders: await db().rentalOrder.groupBy({ by: ["status"], where, _count: true }),
  };

  const problems: string[] = [];
  const lines = await db().rentalOrderItem.findMany({ where });
  const stock = await db().branchStock.findMany({ where: { tenantId } });
  for (const item of await db().equipment.findMany({ where })) {
    const own = lines.filter((line) => line.equipmentId === item.id);
    const out = own.reduce((sum, line) => sum + line.dispatchedQuantity - line.settledQuantity, 0);
    const rented =
      item.trackingType === "BULK"
        ? stock
            .filter((row) => row.equipmentId === item.id)
            .reduce((sum, row) => sum + row.rentedQuantity, 0)
        : await db().equipmentUnit.count({
            where: { tenantId, equipmentId: item.id, status: "RENTED" },
          });
    if (out !== rented)
      problems.push(`${item.code}: ${out} out on orders, ${rented} marked rented`);
  }
  for (const row of stock) {
    if (row.rentedQuantity + row.maintenanceQuantity > row.quantity) {
      problems.push(
        `Stock of equipment ${row.equipmentId} holds less than is rented and in maintenance`,
      );
    }
  }

  console.log("Created in this run:", created);
  console.log("Company totals:", totals);
  for (const [name, rows] of Object.entries(statuses)) {
    console.log(`${name}:`, Object.fromEntries(rows.map((row) => [row.status, row._count])));
  }
  console.log(problems.length ? problems : "Stock figures agree with the orders.");
  if (problems.length) process.exitCode = 1;
}

/**
 * The services allow a transaction 20 seconds, which a script run far from the database can
 * exceed: each query is a round trip. Only this process gets longer.
 */
function allowSlowTransactions() {
  const client = db();
  const original = client.$transaction.bind(client) as (...args: unknown[]) => Promise<unknown>;
  Object.assign(client, {
    $transaction: (work: unknown, options?: object) =>
      original(work, { ...options, maxWait: 30_000, timeout: 180_000 }),
  });
}

async function main() {
  if (env.NODE_ENV === "production") throw new Error("Demo data is not for production");
  allowSlowTransactions();
  const context = await resolveContext();
  const branch = await db().branch.findFirstOrThrow({
    where: { tenantId: context.id, isDefault: true, isActive: true },
  });
  console.log(`Seeding "${context.name}" (${context.id}), branch ${branch.code}`);

  await seedCatalogue(context, branch.id);
  await seedCustomers(context);
  await seedRentals(context, branch.id);
  await seedBookings(context, branch.id);
  await seedQuotations(context, branch.id);
  await seedMaintenance(context, branch.id);
  await verify(context);
}

try {
  await main();
} catch (error) {
  console.error("Seeding stopped:", error instanceof Error ? error.message : error);
  if ((error as { details?: unknown }).details)
    console.error((error as { details: unknown }).details);
  process.exitCode = 1;
} finally {
  await db().$disconnect();
}
