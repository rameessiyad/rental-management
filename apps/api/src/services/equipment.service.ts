import {
  UNIT_TRANSITIONS,
  type BranchQuantities,
  type EquipmentData,
  type EquipmentSummary,
  type Quantities,
  type UnitData,
  type UnitDetail,
  type UnitStatus,
  type UpdateEquipmentData,
  type UpdateUnitData,
} from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { blankToNull } from "../lib/values";
import type { TenantContext } from "./context.service";
import {
  dateOnly,
  findEquipment,
  refused,
  serializable,
  toDate,
  lockEquipment,
} from "./inventory-shared";
import { assertActiveBranch } from "./member.service";

const include = {
  category: { select: { name: true } },
  stock: { include: { branch: { select: { name: true } } } },
  units: { select: { status: true, branchId: true, branch: { select: { name: true } } } },
} satisfies Prisma.EquipmentInclude;

type Row = Prisma.EquipmentGetPayload<{ include: typeof include }>;

const none = (): Quantities => ({ total: 0, available: 0, rented: 0, maintenance: 0 });

export function addQuantities(into: Quantities, from: Quantities) {
  into.total += from.total;
  into.available += from.available;
  into.rented += from.rented;
  into.maintenance += from.maintenance;
}

/** Per-branch figures, from unit statuses or from stock rows depending on the tracking type. */
function branchQuantities(row: Row): BranchQuantities[] {
  if (row.trackingType === "BULK") {
    return row.stock.map((stock) => ({
      branchId: stock.branchId,
      branchName: stock.branch.name,
      total: stock.quantity,
      available: stock.quantity - stock.maintenanceQuantity - stock.rentedQuantity,
      rented: stock.rentedQuantity,
      maintenance: stock.maintenanceQuantity,
    }));
  }
  const branches = new Map<string, BranchQuantities>();
  for (const unit of row.units) {
    // Lost and retired units are history, not inventory.
    if (unit.status === "LOST" || unit.status === "RETIRED") continue;
    const entry = branches.get(unit.branchId) ?? {
      branchId: unit.branchId,
      branchName: unit.branch.name,
      ...none(),
    };
    entry.total += 1;
    if (unit.status === "AVAILABLE") entry.available += 1;
    if (unit.status === "RENTED") entry.rented += 1;
    if (unit.status === "MAINTENANCE") entry.maintenance += 1;
    branches.set(unit.branchId, entry);
  }
  return [...branches.values()];
}

function toSummary(row: Row): EquipmentSummary {
  const branches = branchQuantities(row).sort((a, b) => a.branchName.localeCompare(b.branchName));
  const totals = none();
  branches.forEach((branch) => addQuantities(totals, branch));
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    trackingType: row.trackingType,
    description: row.description,
    brand: row.brand,
    model: row.model,
    manufacturer: row.manufacturer,
    imageUrl: row.imageUrl,
    unitOfMeasure: row.unitOfMeasure,
    rentalRate: row.rentalRate?.toString() ?? null,
    ratePeriod: row.ratePeriod,
    securityDeposit: row.securityDeposit?.toString() ?? null,
    replacementValue: row.replacementValue?.toString() ?? null,
    purchaseCost: row.purchaseCost?.toString() ?? null,
    minStockLevel: row.minStockLevel,
    lowStock: row.isActive && row.minStockLevel !== null && totals.available < row.minStockLevel,
    isActive: row.isActive,
    ...totals,
    branches,
  };
}

export async function listEquipment(
  { id: tenantId }: TenantContext,
  where: Prisma.EquipmentWhereInput = {},
) {
  const rows = await db().equipment.findMany({
    where: { ...where, tenantId },
    include,
    orderBy: { name: "asc" },
  });
  return rows.map(toSummary);
}

export async function getEquipment(context: TenantContext, id: string) {
  const [equipment] = await listEquipment(context, { id });
  if (!equipment) throw HttpError.notFound("Equipment not found");
  return equipment;
}

type OptionalFields = Omit<
  UpdateEquipmentData,
  "name" | "code" | "categoryId" | "unitOfMeasure" | "isActive"
>;

/** Form strings to column values: "" clears a field, undefined leaves it alone. */
function optionalColumns({ ratePeriod, minStockLevel, ...text }: OptionalFields) {
  return {
    ...blankToNull(text),
    ratePeriod: ratePeriod === undefined ? undefined : ratePeriod || null,
    minStockLevel:
      minStockLevel === undefined ? undefined : minStockLevel ? Number(minStockLevel) : null,
  };
}

async function assertCategory(tx: Transaction, tenantId: string, id: string) {
  const category = await tx.equipmentCategory.findFirst({
    where: { id, tenantId, isActive: true },
    select: { id: true },
  });
  if (!category) throw refused("categoryId", "Choose an active category");
}

async function assertCodeFree(tx: Transaction, tenantId: string, code: string, id?: string) {
  const clash = await tx.equipment.findFirst({
    where: { tenantId, code, NOT: id ? { id } : undefined },
    select: { id: true },
  });
  if (clash) throw refused("code", "Other equipment already uses this code");
}

/** Asset numbers are unique across the company; serial numbers within one equipment. */
async function assertUnitUnique(
  tx: Transaction,
  tenantId: string,
  equipmentId: string,
  { assetNumber, serialNumber }: { assetNumber?: string; serialNumber?: string },
  { id, path = "" }: { id?: string; path?: string } = {},
) {
  const NOT = id ? { id } : undefined;
  if (
    assetNumber &&
    (await tx.equipmentUnit.findFirst({ where: { tenantId, assetNumber, NOT } }))
  ) {
    throw refused(`${path}assetNumber`, `Asset number ${assetNumber} is already in use`);
  }
  const serial = { tenantId, equipmentId, serialNumber, NOT };
  if (serialNumber && (await tx.equipmentUnit.findFirst({ where: serial }))) {
    throw refused(`${path}serialNumber`, `Serial number ${serialNumber} is already in use`);
  }
}

async function insertUnit(
  tx: Transaction,
  tenantId: string,
  equipmentId: string,
  unit: UnitData,
  path = "",
) {
  await assertActiveBranch(tx, tenantId, unit.branchId);
  await assertUnitUnique(tx, tenantId, equipmentId, unit, { path });
  return tx.equipmentUnit.create({
    data: {
      tenantId,
      equipmentId,
      branchId: unit.branchId,
      assetNumber: unit.assetNumber,
      serialNumber: unit.serialNumber || null,
      purchaseDate: toDate(unit.purchaseDate),
      purchaseCost: unit.purchaseCost || null,
      status: unit.status,
      notes: unit.notes || null,
    },
  });
}

export async function createEquipment(context: TenantContext, data: EquipmentData) {
  const tenantId = context.id;
  const { units = [], initialStock = [], trackingType, name, code, categoryId, ...rest } = data;
  const { unitOfMeasure, isActive, ...optional } = rest;
  const stock = initialStock.filter((entry) => entry.quantity > 0);
  if (trackingType === "BULK" && units.length) {
    throw refused("units", "Bulk equipment has quantities, not units");
  }
  if (trackingType === "SERIALIZED" && stock.length) {
    throw refused("initialStock", "Serialized equipment has units, not quantities");
  }
  if (new Set(stock.map((entry) => entry.branchId)).size !== stock.length) {
    throw refused("initialStock", "List each branch once");
  }

  const id = await serializable(async (tx) => {
    await assertCategory(tx, tenantId, categoryId);
    await assertCodeFree(tx, tenantId, code);
    const equipment = await tx.equipment.create({
      data: {
        ...optionalColumns(optional),
        tenantId,
        name,
        code,
        categoryId,
        trackingType,
        unitOfMeasure,
        isActive,
      },
    });
    for (const [index, unit] of units.entries()) {
      await insertUnit(tx, tenantId, equipment.id, unit, `units.${index}.`);
    }
    for (const { branchId, quantity } of stock) {
      await assertActiveBranch(tx, tenantId, branchId);
      const key = { tenantId, equipmentId: equipment.id, branchId };
      await tx.branchStock.create({ data: { ...key, quantity } });
      await tx.stockMovement.create({
        data: {
          ...key,
          type: "INITIAL",
          quantity,
          balanceAfter: quantity,
          reason: "Opening stock",
          createdById: context.membershipId,
        },
      });
    }
    return equipment.id;
  });
  return getEquipment(context, id);
}

export async function updateEquipment(
  context: TenantContext,
  id: string,
  data: UpdateEquipmentData,
) {
  const tenantId = context.id;
  const { name, code, categoryId, unitOfMeasure, isActive, ...optional } = data;
  await serializable(async (tx) => {
    await lockEquipment(tx, tenantId, [id]);
    const current = await findEquipment(tx, tenantId, id);
    if (categoryId && categoryId !== current.categoryId) {
      await assertCategory(tx, tenantId, categoryId);
    }
    if (code) await assertCodeFree(tx, tenantId, code, id);
    await tx.equipment.update({
      where: { tenantId_id: { tenantId, id } },
      data: { ...optionalColumns(optional), name, code, categoryId, unitOfMeasure, isActive },
    });
  });
  return getEquipment(context, id);
}

const unitInclude = { branch: { select: { name: true } } } as const;

function toUnit(row: Prisma.EquipmentUnitGetPayload<{ include: typeof unitInclude }>): UnitDetail {
  return {
    id: row.id,
    equipmentId: row.equipmentId,
    assetNumber: row.assetNumber,
    serialNumber: row.serialNumber,
    branchId: row.branchId,
    branchName: row.branch.name,
    purchaseDate: dateOnly(row.purchaseDate),
    purchaseCost: row.purchaseCost?.toString() ?? null,
    status: row.status,
    notes: row.notes,
  };
}

export async function listUnits({ id: tenantId }: TenantContext, equipmentId: string) {
  await findEquipment(db(), tenantId, equipmentId);
  const units = await db().equipmentUnit.findMany({
    where: { tenantId, equipmentId },
    include: unitInclude,
    orderBy: { assetNumber: "asc" },
  });
  return units.map(toUnit);
}

export async function createUnit(
  { id: tenantId }: TenantContext,
  equipmentId: string,
  data: UnitData,
) {
  return serializable(async (tx) => {
    const equipment = await findEquipment(tx, tenantId, equipmentId);
    if (equipment.trackingType !== "SERIALIZED") {
      throw HttpError.conflict("Bulk equipment does not have individual units");
    }
    const unit = await insertUnit(tx, tenantId, equipmentId, data);
    return toUnit(
      await tx.equipmentUnit.findUniqueOrThrow({ where: { id: unit.id }, include: unitInclude }),
    );
  });
}

async function findUnit(tx: Transaction, tenantId: string, id: string) {
  const unit = await tx.equipmentUnit.findFirst({ where: { id, tenantId } });
  if (!unit) throw HttpError.notFound("Unit not found");
  return unit;
}

/** Held by a workflow, so neither its status nor its branch may be edited by hand. */
const held: readonly UnitStatus[] = ["MAINTENANCE", "RENTED", "RESERVED"];

export async function updateUnit(
  { id: tenantId }: TenantContext,
  id: string,
  data: UpdateUnitData,
) {
  const { assetNumber, branchId, purchaseDate, ...optional } = data;
  return serializable(async (tx) => {
    const unit = await findUnit(tx, tenantId, id);
    await lockEquipment(tx, tenantId, [unit.equipmentId]);
    if (branchId && branchId !== unit.branchId) {
      if (held.includes(unit.status)) {
        throw refused("branchId", "This unit cannot move while it is in use or in maintenance");
      }
      await assertActiveBranch(tx, tenantId, branchId);
    }
    await assertUnitUnique(tx, tenantId, unit.equipmentId, data, { id });
    const updated = await tx.equipmentUnit.update({
      where: { tenantId_id: { tenantId, id } },
      data: {
        ...blankToNull(optional),
        assetNumber,
        branchId,
        purchaseDate: toDate(purchaseDate),
      },
      include: unitInclude,
    });
    return toUnit(updated);
  });
}

export async function setUnitStatus(
  { id: tenantId }: TenantContext,
  id: string,
  status: UnitStatus,
) {
  return serializable(async (tx) => {
    const unit = await findUnit(tx, tenantId, id);
    await lockEquipment(tx, tenantId, [unit.equipmentId]);
    if (!UNIT_TRANSITIONS[unit.status].includes(status)) {
      throw refused(
        "status",
        `A unit cannot be changed from ${unit.status.toLowerCase()} to ${status.toLowerCase()} here`,
      );
    }
    const updated = await tx.equipmentUnit.update({
      where: { tenantId_id: { tenantId, id } },
      data: { status },
      include: unitInclude,
    });
    return toUnit(updated);
  });
}
