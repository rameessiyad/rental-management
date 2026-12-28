import type {
  AdjustmentData,
  BranchQuantities,
  InventoryOverview,
  MovementDetail,
  TrackingType,
} from "@rental/shared";
import { HttpError } from "../lib/http-error";
import { db } from "../lib/prisma";
import type { TenantContext } from "./context.service";
import { addQuantities, listEquipment } from "./equipment.service";
import { findEquipment, refused, serializable, lockEquipment } from "./inventory-shared";

export interface OverviewFilters {
  branchId?: string;
  categoryId?: string;
  equipmentId?: string;
  trackingType?: TrackingType;
  status?: "active" | "inactive";
}

export async function getOverview(
  context: TenantContext,
  { branchId, categoryId, equipmentId, trackingType, status }: OverviewFilters,
): Promise<InventoryOverview> {
  let items = await listEquipment(context, {
    id: equipmentId,
    categoryId,
    trackingType,
    isActive: status && status === "active",
  });
  if (branchId) {
    // Narrow every figure to the one branch, dropping equipment it does not hold.
    items = items.flatMap((item) => {
      const here = item.branches.find((branch) => branch.branchId === branchId);
      if (!here) return [];
      const { total, available, rented, maintenance } = here;
      return [{ ...item, total, available, rented, maintenance, branches: [here] }];
    });
  }

  const summary = {
    types: items.length,
    lowStock: items.filter((item) => item.lowStock).length,
    total: 0,
    available: 0,
    rented: 0,
    maintenance: 0,
  };
  const branches = new Map<string, BranchQuantities>();
  for (const item of items) {
    addQuantities(summary, item);
    for (const branch of item.branches) {
      const entry = branches.get(branch.branchId);
      if (entry) addQuantities(entry, branch);
      else branches.set(branch.branchId, { ...branch });
    }
  }
  return {
    summary,
    branches: [...branches.values()].sort((a, b) => a.branchName.localeCompare(b.branchName)),
    items,
  };
}

export async function listMovements(
  { id: tenantId }: TenantContext,
  equipmentId?: string,
): Promise<MovementDetail[]> {
  const rows = await db().stockMovement.findMany({
    where: { tenantId, equipmentId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
    include: {
      equipment: { select: { name: true } },
      branch: { select: { name: true } },
      createdBy: { select: { user: { select: { fullName: true } } } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    equipmentId: row.equipmentId,
    equipmentName: row.equipment.name,
    branchName: row.branch.name,
    type: row.type,
    quantity: row.quantity,
    balanceAfter: row.balanceAfter,
    reason: row.reason,
    notes: row.notes,
    createdBy: row.createdBy.user.fullName,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** The only way a bulk quantity changes after opening stock. Always leaves a movement. */
export async function adjustStock(context: TenantContext, data: AdjustmentData) {
  const tenantId = context.id;
  const { equipmentId, branchId, type, quantity, reason, notes } = data;

  await serializable(async (tx) => {
    await lockEquipment(tx, tenantId, [equipmentId]);
    const equipment = await findEquipment(tx, tenantId, equipmentId);
    if (equipment.trackingType !== "BULK") {
      throw refused("equipmentId", "Serialized equipment is changed unit by unit");
    }
    const branch = await tx.branch.findFirst({ where: { id: branchId, tenantId } });
    if (!branch) throw HttpError.notFound("Branch not found");
    if (type === "STOCK_IN" && !branch.isActive) {
      throw refused("branchId", "Stock cannot be added to an inactive branch");
    }

    const where = { equipmentId_branchId: { equipmentId, branchId } };
    const stock = await tx.branchStock.findUnique({ where });
    const current = stock?.quantity ?? 0;
    const committed = (stock?.maintenanceQuantity ?? 0) + (stock?.rentedQuantity ?? 0);
    const next =
      type === "STOCK_IN"
        ? current + quantity
        : type === "STOCK_OUT"
          ? current - quantity
          : quantity;

    if (next < committed) {
      throw refused(
        "quantity",
        type === "STOCK_OUT"
          ? `Only ${current - committed} available at this branch`
          : `${committed} are in maintenance or rented, so the total cannot be lower`,
      );
    }
    if (next === current) throw refused("quantity", "This would not change anything");

    await tx.branchStock.upsert({
      where,
      create: { tenantId, equipmentId, branchId, quantity: next },
      update: { quantity: next },
    });
    await tx.stockMovement.create({
      data: {
        tenantId,
        equipmentId,
        branchId,
        type,
        quantity: next - current,
        balanceAfter: next,
        reason,
        notes: notes || null,
        createdById: context.membershipId,
      },
    });
  });
}
