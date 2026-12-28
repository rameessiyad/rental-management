import type {
  MaintenanceData,
  MaintenanceDetail,
  MaintenanceStatus,
  MaintenanceStatusData,
  UpdateMaintenanceData,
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

const include = {
  equipment: { select: { name: true } },
  unit: { select: { assetNumber: true } },
  branch: { select: { name: true } },
  createdBy: { select: { user: { select: { fullName: true } } } },
} satisfies Prisma.MaintenanceInclude;

function toDetail(
  row: Prisma.MaintenanceGetPayload<{ include: typeof include }>,
): MaintenanceDetail {
  return {
    id: row.id,
    equipmentId: row.equipmentId,
    equipmentName: row.equipment.name,
    unitId: row.unitId,
    assetNumber: row.unit?.assetNumber ?? null,
    branchId: row.branchId,
    branchName: row.branch.name,
    quantity: row.quantity,
    type: row.type,
    status: row.status,
    description: row.description,
    notes: row.notes,
    reportedDate: dateOnly(row.reportedDate)!,
    startDate: dateOnly(row.startDate),
    completionDate: dateOnly(row.completionDate),
    cost: row.cost?.toString() ?? null,
    createdBy: row.createdBy.user.fullName,
  };
}

async function find(tx: Transaction, tenantId: string, id: string) {
  const record = await tx.maintenance.findFirst({ where: { id, tenantId }, include });
  if (!record) throw HttpError.notFound("Maintenance record not found");
  return record;
}

export async function listMaintenance({ id: tenantId }: TenantContext, equipmentId?: string) {
  const rows = await db().maintenance.findMany({
    where: { tenantId, equipmentId },
    include,
    orderBy: [{ reportedDate: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toDetail);
}

export async function getMaintenance({ id: tenantId }: TenantContext, id: string) {
  return toDetail(await find(db(), tenantId, id));
}

/** Damaged units with no record yet: the things waiting to be booked in. */
export async function listDamagedUnits({ id: tenantId }: TenantContext) {
  const units = await db().equipmentUnit.findMany({
    where: { tenantId, status: "DAMAGED" },
    select: {
      id: true,
      equipmentId: true,
      assetNumber: true,
      equipment: { select: { name: true } },
      branch: { select: { name: true } },
    },
    orderBy: { assetNumber: "asc" },
  });
  return units.map((unit) => ({
    unitId: unit.id,
    equipmentId: unit.equipmentId,
    assetNumber: unit.assetNumber,
    equipmentName: unit.equipment.name,
    branchName: unit.branch.name,
  }));
}

const today = () => new Date(new Date().toISOString().slice(0, 10));

export async function createMaintenance(context: TenantContext, data: MaintenanceData) {
  const tenantId = context.id;
  const { equipmentId, status = "PENDING" } = data;

  return serializable(async (tx) => {
    await lockEquipment(tx, tenantId, [equipmentId]);
    const equipment = await findEquipment(tx, tenantId, equipmentId);
    let target: { unitId: string | null; branchId: string; quantity: number };

    if (equipment.trackingType === "SERIALIZED") {
      if (!data.unitId) throw refused("unitId", "Select the unit");
      const unit = await tx.equipmentUnit.findFirst({
        where: { id: data.unitId, tenantId, equipmentId },
      });
      if (!unit) throw refused("unitId", "Select a unit of this equipment");
      if (unit.status !== "AVAILABLE" && unit.status !== "DAMAGED") {
        throw refused("unitId", `This unit is ${unit.status.toLowerCase()}`);
      }
      await tx.equipmentUnit.update({ where: { id: unit.id }, data: { status: "MAINTENANCE" } });
      target = { unitId: unit.id, branchId: unit.branchId, quantity: 1 };
    } else {
      if (!data.branchId) throw refused("branchId", "Select a branch");
      const quantity = data.quantity ?? 1;
      const where = { equipmentId_branchId: { equipmentId, branchId: data.branchId } };
      // The tenant of this row is implied by `equipmentId`, which was checked above.
      const stock = await tx.branchStock.findUnique({ where });
      const available = stock
        ? stock.quantity - stock.maintenanceQuantity - stock.rentedQuantity
        : 0;
      if (quantity > available) {
        throw refused("quantity", `Only ${available} available at this branch`);
      }
      await tx.branchStock.update({
        where,
        data: { maintenanceQuantity: { increment: quantity } },
      });
      target = { unitId: null, branchId: data.branchId, quantity };
    }

    const row = await tx.maintenance.create({
      data: {
        tenantId,
        equipmentId,
        ...target,
        type: data.type,
        status,
        description: data.description,
        notes: data.notes || null,
        cost: data.cost || null,
        reportedDate: new Date(data.reportedDate),
        startDate: status === "IN_PROGRESS" ? today() : null,
        createdById: context.membershipId,
      },
      include,
    });
    return toDetail(row);
  });
}

export async function updateMaintenance(
  { id: tenantId }: TenantContext,
  id: string,
  data: UpdateMaintenanceData,
) {
  const { type, description, reportedDate, ...optional } = data;
  await find(db(), tenantId, id);
  const row = await db().maintenance.update({
    where: { id, tenantId },
    data: {
      ...blankToNull(optional),
      type,
      description,
      reportedDate: toDate(reportedDate) ?? undefined,
    },
    include,
  });
  return toDetail(row);
}

const NEXT: Record<MaintenanceStatus, readonly MaintenanceStatus[]> = {
  PENDING: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  // Closed records are history.
  COMPLETED: [],
  CANCELLED: [],
};

export async function setMaintenanceStatus(
  { id: tenantId }: TenantContext,
  id: string,
  data: MaintenanceStatusData,
) {
  const { status } = data;
  return serializable(async (tx) => {
    const record = await find(tx, tenantId, id);
    if (!NEXT[record.status].includes(status)) {
      throw refused("status", `This record is already ${record.status.toLowerCase()}`);
    }

    const closing = status !== "IN_PROGRESS";
    const completionDate = status === "COMPLETED" ? (toDate(data.completionDate) ?? today()) : null;
    if (completionDate && completionDate < record.reportedDate) {
      throw refused("completionDate", "Cannot be before the reported date");
    }

    if (closing && record.unitId) {
      await tx.equipmentUnit.update({
        where: { id: record.unitId },
        data: { status: data.unitStatus ?? "AVAILABLE" },
      });
    } else if (closing) {
      await tx.branchStock.update({
        where: {
          equipmentId_branchId: { equipmentId: record.equipmentId, branchId: record.branchId },
        },
        data: { maintenanceQuantity: { decrement: record.quantity } },
      });
    }

    const row = await tx.maintenance.update({
      where: { id },
      data: {
        status,
        completionDate,
        cost: data.cost || undefined,
        startDate: status === "IN_PROGRESS" ? today() : undefined,
      },
      include,
    });
    return toDetail(row);
  });
}
