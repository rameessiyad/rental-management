import type {
  AddressData,
  CustomerAddressDetail,
  CustomerData,
  CustomerDetail,
  CustomerDuplicate,
  CustomerListQuery,
  CustomerPage,
  CustomerSummary,
  DuplicateCheckData,
  UpdateAddressData,
  UpdateCustomerData,
} from "@rental/shared";
import type { CustomerAddress, Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { blankToNull } from "../lib/values";
import type { TenantContext } from "./context.service";
import { dateOnly, refused, toDate } from "./inventory-shared";

// Every query here filters by `tenantId` from the authenticated session.

const summaryInclude = {
  addresses: { where: { isDefaultBilling: true }, select: { city: true } },
} satisfies Prisma.CustomerInclude;

type SummaryRow = Prisma.CustomerGetPayload<{ include: typeof summaryInclude }>;

const toSummary = (row: SummaryRow): CustomerSummary => ({
  id: row.id,
  type: row.type,
  code: row.code,
  name: row.name,
  contactPerson: row.contactPerson,
  email: row.email,
  phone: row.phone,
  city: row.addresses[0]?.city ?? null,
  isActive: row.isActive,
});

function toAddress(row: CustomerAddress): CustomerAddressDetail {
  return {
    id: row.id,
    type: row.type,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    city: row.city,
    state: row.state,
    country: row.country,
    postalCode: row.postalCode,
    isDefaultBilling: row.isDefaultBilling,
    isDefaultDelivery: row.isDefaultDelivery,
  };
}

async function findCustomer(tx: Transaction, tenantId: string, id: string) {
  const customer = await tx.customer.findFirst({
    where: { id, tenantId },
    include: {
      addresses: { orderBy: { createdAt: "asc" } },
      createdBy: { select: { user: { select: { fullName: true } } } },
    },
  });
  // Another company's customer is indistinguishable from one that does not exist.
  if (!customer) throw HttpError.notFound("Customer not found");
  return customer;
}

export async function getCustomer(
  { id: tenantId }: TenantContext,
  id: string,
): Promise<CustomerDetail> {
  const row = await findCustomer(db(), tenantId, id);
  const billing = row.addresses.find((address) => address.isDefaultBilling);
  return {
    ...toSummary({ ...row, addresses: billing ? [billing] : [] }),
    alternatePhone: row.alternatePhone,
    website: row.website,
    registrationNumber: row.registrationNumber,
    taxNumber: row.taxNumber,
    industry: row.industry,
    dateOfBirth: dateOnly(row.dateOfBirth),
    gender: row.gender,
    notes: row.notes,
    internalRemarks: row.internalRemarks,
    createdBy: row.createdBy.user.fullName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    addresses: row.addresses.map(toAddress),
  };
}

/** Digits only, so "+91 98765-43210" and "9876543210" can be recognised as one number. */
const digitsOf = (phone: string | undefined | null) => phone?.replace(/\D/g, "") || null;

function matching(search: string): Prisma.CustomerWhereInput {
  const text = { contains: search, mode: "insensitive" } as const;
  const or: Prisma.CustomerWhereInput[] = [
    { name: text },
    { code: text },
    { email: text },
    { contactPerson: text },
  ];
  // Only for input that looks like a phone number, not "Unit 42".
  const digits = /^[\d\s()+.-]{3,}$/.test(search) ? digitsOf(search) : null;
  if (digits) or.push({ phoneDigits: { contains: digits } });
  return { OR: or };
}

const orders = {
  name: [{ name: "asc" }, { id: "asc" }],
  code: [{ code: "asc" }],
  newest: [{ createdAt: "desc" }, { id: "desc" }],
} satisfies Record<CustomerListQuery["sort"], Prisma.CustomerOrderByWithRelationInput[]>;

export async function listCustomers(
  { id: tenantId }: TenantContext,
  { page, pageSize, search, type, status, sort }: CustomerListQuery,
): Promise<CustomerPage> {
  const where: Prisma.CustomerWhereInput = {
    tenantId,
    type,
    isActive: status && status === "active",
    ...(search ? matching(search) : {}),
  };
  const [rows, total] = await Promise.all([
    db().customer.findMany({
      where,
      include: summaryInclude,
      orderBy: orders[sort],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().customer.count({ where }),
  ]);
  return { items: rows.map(toSummary), total, page, pageSize };
}

/** For pickers in other modules. Inactive customers cannot be picked unless asked for. */
export async function lookupCustomers(
  context: TenantContext,
  search: string,
  includeInactive: boolean,
) {
  const rows = await db().customer.findMany({
    where: {
      tenantId: context.id,
      isActive: includeInactive ? undefined : true,
      ...(search ? matching(search) : {}),
    },
    include: summaryInclude,
    orderBy: { name: "asc" },
    take: 20,
  });
  return rows.map(toSummary);
}

/** Possible duplicates to warn about. Shared contact details are legitimate, so never refused. */
export async function findDuplicates(
  { id: tenantId }: TenantContext,
  { email, phone, taxNumber, excludeId }: DuplicateCheckData,
): Promise<CustomerDuplicate[]> {
  const digits = digitsOf(phone);
  // The last ten digits, so a country code does not hide a match.
  const tail = digits && digits.length >= 7 ? digits.slice(-10) : null;
  const or: Prisma.CustomerWhereInput[] = [];
  if (email) or.push({ email });
  if (tail) or.push({ phoneDigits: { endsWith: tail } });
  if (taxNumber) or.push({ taxNumber });
  if (or.length === 0) return [];

  const rows = await db().customer.findMany({
    where: { tenantId, OR: or, NOT: excludeId ? { id: excludeId } : undefined },
    orderBy: { name: "asc" },
    take: 5,
  });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.isActive,
    matched: [
      ...(email && row.email === email ? (["email"] as const) : []),
      ...(tail && row.phoneDigits?.endsWith(tail) ? (["phone"] as const) : []),
      ...(taxNumber && row.taxNumber === taxNumber ? (["tax number"] as const) : []),
    ],
  }));
}

const formatCode = (prefix: string, number: number) =>
  `${prefix}-${String(number).padStart(4, "0")}`;

const codeTaken = async (tx: Transaction, tenantId: string, code: string, id?: string) =>
  Boolean(
    await tx.customer.findFirst({
      where: { tenantId, code, NOT: id ? { id } : undefined },
      select: { id: true },
    }),
  );

/** A preview only: the number is reserved when the customer is saved. */
export async function nextCode({ id: tenantId }: TenantContext) {
  const tenant = await db().tenant.findUniqueOrThrow({ where: { id: tenantId } });
  let number = tenant.customerCodeNext;
  while (await codeTaken(db(), tenantId, formatCode(tenant.customerCodePrefix, number))) {
    number += 1;
  }
  return { code: formatCode(tenant.customerCodePrefix, number) };
}

/**
 * Incrementing the company's counter locks its row until commit, so simultaneous creations
 * queue up and each gets its own number. Numbers already typed in by hand are skipped.
 */
async function assignCode(tx: Transaction, tenantId: string) {
  for (;;) {
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: { customerCodeNext: { increment: 1 } },
    });
    const code = formatCode(tenant.customerCodePrefix, tenant.customerCodeNext - 1);
    if (!(await codeTaken(tx, tenantId, code))) return code;
  }
}

type Fields = Omit<UpdateCustomerData, "type" | "code" | "name" | "isActive">;

/** Form values to columns. Fields belonging to the other customer type are cleared. */
function columns(type: CustomerData["type"], data: Fields) {
  const { dateOfBirth, gender, phone, ...text } = data;
  return {
    ...blankToNull(text),
    phone: phone === undefined ? undefined : phone || null,
    phoneDigits: phone === undefined ? undefined : digitsOf(phone),
    ...(type === "BUSINESS"
      ? { dateOfBirth: null, gender: null }
      : {
          dateOfBirth: toDate(dateOfBirth),
          gender: gender === undefined ? undefined : gender || null,
          contactPerson: null,
          website: null,
          registrationNumber: null,
          industry: null,
        }),
  };
}

const duplicateCode = () => refused("code", "Another customer already uses this code");

export async function createCustomer(context: TenantContext, data: CustomerData) {
  const tenantId = context.id;
  const { addresses = [], type, name, code, isActive, ...fields } = data;

  // The first address is the default for anything no address was marked for.
  const billing = Math.max(
    0,
    addresses.findIndex((address) => address.isDefaultBilling),
  );
  const delivery = Math.max(
    0,
    addresses.findIndex((address) => address.isDefaultDelivery),
  );

  const id = await db()
    .$transaction(async (tx) => {
      if (code && (await codeTaken(tx, tenantId, code))) throw duplicateCode();
      const customer = await tx.customer.create({
        data: {
          ...columns(type, fields),
          tenantId,
          type,
          name,
          code: code || (await assignCode(tx, tenantId)),
          isActive,
          createdById: context.membershipId,
        },
      });
      for (const [index, address] of addresses.entries()) {
        await tx.customerAddress.create({
          data: {
            ...addressColumns(address),
            tenantId,
            customerId: customer.id,
            isDefaultBilling: index === billing,
            isDefaultDelivery: index === delivery,
          },
        });
      }
      return customer.id;
    })
    .catch(onUniqueCode);
  return getCustomer(context, id);
}

/** Two people saving the same typed code at once: the database constraint decides. */
function onUniqueCode(error: unknown): never {
  if ((error as { code?: unknown } | null)?.code === "P2002") throw duplicateCode();
  throw error;
}

export async function updateCustomer(context: TenantContext, id: string, data: UpdateCustomerData) {
  const tenantId = context.id;
  const { type, name, code, isActive, ...fields } = data;
  await db()
    .$transaction(async (tx) => {
      const current = await findCustomer(tx, tenantId, id);
      if (code && (await codeTaken(tx, tenantId, code, id))) throw duplicateCode();
      await tx.customer.update({
        where: { tenantId_id: { tenantId, id } },
        data: {
          ...columns(type ?? current.type, fields),
          type,
          name,
          // An emptied code box keeps the existing code.
          code: code || undefined,
          isActive,
        },
      });
    })
    .catch(onUniqueCode);
  return getCustomer(context, id);
}

/** Only for records created by mistake: anything referencing the customer blocks it. */
export async function deleteCustomer({ id: tenantId }: TenantContext, id: string) {
  await findCustomer(db(), tenantId, id);
  try {
    await db().customer.delete({ where: { tenantId_id: { tenantId, id } } });
  } catch (error) {
    if ((error as { code?: unknown }).code !== "P2003") throw error;
    throw HttpError.conflict(
      "This customer has business records, so it cannot be deleted. Deactivate it instead.",
    );
  }
}

export async function listAddresses({ id: tenantId }: TenantContext, customerId: string) {
  return (await findCustomer(db(), tenantId, customerId)).addresses.map(toAddress);
}

function addressColumns(data: AddressData) {
  const { addressLine2, state, postalCode } = data;
  return {
    type: data.type,
    addressLine1: data.addressLine1,
    city: data.city,
    country: data.country,
    addressLine2: addressLine2 || null,
    state: state || null,
    postalCode: postalCode || null,
  };
}

const flags = ["isDefaultBilling", "isDefaultDelivery"] as const;

/** Takes a default away from the other addresses before one claims it. */
async function claimDefaults(
  tx: Transaction,
  tenantId: string,
  customerId: string,
  claimed: Partial<Record<(typeof flags)[number], boolean>>,
) {
  for (const flag of flags) {
    if (!claimed[flag]) continue;
    await tx.customerAddress.updateMany({
      where: { tenantId, customerId, [flag]: true },
      data: { [flag]: false },
    });
  }
}

/** While a customer has addresses, one of them is the default of each kind. */
async function ensureDefaults(tx: Transaction, tenantId: string, customerId: string) {
  for (const flag of flags) {
    const where = { tenantId, customerId };
    if (await tx.customerAddress.findFirst({ where: { ...where, [flag]: true } })) continue;
    const oldest = await tx.customerAddress.findFirst({ where, orderBy: { createdAt: "asc" } });
    if (oldest) {
      await tx.customerAddress.update({ where: { id: oldest.id }, data: { [flag]: true } });
    }
  }
}

/** Address writes are serialised per customer by locking the customer row first. */
function withCustomer(
  tenantId: string,
  customerId: string,
  work: (tx: Transaction) => Promise<unknown>,
) {
  return db().$transaction(async (tx) => {
    // Touching the row locks it and records that the customer changed.
    const { count } = await tx.customer.updateMany({
      where: { id: customerId, tenantId },
      data: { updatedAt: new Date() },
    });
    if (count === 0) throw HttpError.notFound("Customer not found");
    await work(tx);
  });
}

async function findAddress(tx: Transaction, tenantId: string, customerId: string, id: string) {
  const address = await tx.customerAddress.findFirst({ where: { id, tenantId, customerId } });
  if (!address) throw HttpError.notFound("Address not found");
  return address;
}

export async function addAddress(context: TenantContext, customerId: string, data: AddressData) {
  const tenantId = context.id;
  await withCustomer(tenantId, customerId, async (tx) => {
    if ((await tx.customerAddress.count({ where: { tenantId, customerId } })) >= 20) {
      throw HttpError.conflict("A customer can have at most 20 addresses");
    }
    await claimDefaults(tx, tenantId, customerId, data);
    await tx.customerAddress.create({
      data: {
        ...addressColumns(data),
        tenantId,
        customerId,
        isDefaultBilling: data.isDefaultBilling,
        isDefaultDelivery: data.isDefaultDelivery,
      },
    });
    await ensureDefaults(tx, tenantId, customerId);
  });
  return listAddresses(context, customerId);
}

export async function updateAddress(
  context: TenantContext,
  customerId: string,
  addressId: string,
  data: UpdateAddressData,
) {
  const tenantId = context.id;
  await withCustomer(tenantId, customerId, async (tx) => {
    await findAddress(tx, tenantId, customerId, addressId);
    await claimDefaults(tx, tenantId, customerId, data);
    const { addressLine2, state, postalCode, ...required } = data;
    await tx.customerAddress.update({
      where: { id: addressId },
      data: { ...required, ...blankToNull({ addressLine2, state, postalCode }) },
    });
    await ensureDefaults(tx, tenantId, customerId);
  });
  return listAddresses(context, customerId);
}

export async function removeAddress(context: TenantContext, customerId: string, addressId: string) {
  const tenantId = context.id;
  await withCustomer(tenantId, customerId, async (tx) => {
    await findAddress(tx, tenantId, customerId, addressId);
    await tx.customerAddress.delete({ where: { id: addressId } });
    await ensureDefaults(tx, tenantId, customerId);
  });
  return listAddresses(context, customerId);
}
