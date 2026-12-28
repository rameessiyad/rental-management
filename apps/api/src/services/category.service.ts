import type { CategoryData, CategorySummary, UpdateCategoryData } from "@rental/shared";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { blankToNull } from "../lib/values";
import type { TenantContext } from "./context.service";
import { refused, serializable } from "./inventory-shared";

const withCount = { _count: { select: { equipment: true } } } as const;
type Row = Prisma.EquipmentCategoryGetPayload<{ include: typeof withCount }>;

const toSummary = (row: Row): CategorySummary => ({
  id: row.id,
  name: row.name,
  code: row.code,
  description: row.description,
  parentId: row.parentId,
  isActive: row.isActive,
  equipmentCount: row._count.equipment,
  createdAt: row.createdAt.toISOString(),
});

async function find(tx: Transaction, tenantId: string, id: string) {
  const category = await tx.equipmentCategory.findFirst({
    where: { id, tenantId },
    include: withCount,
  });
  if (!category) throw HttpError.notFound("Category not found");
  return category;
}

export async function listCategories({ id: tenantId }: TenantContext) {
  const rows = await db().equipmentCategory.findMany({
    where: { tenantId },
    include: withCount,
    orderBy: { name: "asc" },
  });
  return rows.map(toSummary);
}

export async function getCategory({ id: tenantId }: TenantContext, id: string) {
  return toSummary(await find(db(), tenantId, id));
}

/** Codes are unique across the company; names among categories sharing a parent. */
async function assertUnique(
  tx: Transaction,
  tenantId: string,
  { name, code, parentId }: { name: string; code: string; parentId: string | null },
  id?: string,
) {
  const NOT = id ? { id } : undefined;
  if (await tx.equipmentCategory.findFirst({ where: { tenantId, code, NOT } })) {
    throw refused("code", "Another category already uses this code");
  }
  const sameName = { equals: name, mode: "insensitive" } as const;
  if (
    await tx.equipmentCategory.findFirst({ where: { tenantId, parentId, name: sameName, NOT } })
  ) {
    throw refused("name", "A category with this name already exists here");
  }
}

/** The parent must be this company's, and not the category itself or one of its children. */
async function assertParent(tx: Transaction, tenantId: string, parentId: string, id?: string) {
  let current: string | null = parentId;
  while (current) {
    if (current === id) throw refused("parentId", "A category cannot sit under itself");
    const parent: { parentId: string | null } | null = await tx.equipmentCategory.findFirst({
      where: { id: current, tenantId },
      select: { parentId: true },
    });
    if (!parent) throw refused("parentId", "Choose a parent category from the list");
    current = parent.parentId;
  }
}

export async function createCategory({ id: tenantId }: TenantContext, data: CategoryData) {
  const parentId = data.parentId || null;
  return serializable(async (tx) => {
    if (parentId) await assertParent(tx, tenantId, parentId);
    await assertUnique(tx, tenantId, { ...data, parentId });
    const row = await tx.equipmentCategory.create({
      data: {
        tenantId,
        parentId,
        name: data.name,
        code: data.code,
        description: data.description || null,
        isActive: data.isActive,
      },
      include: withCount,
    });
    return toSummary(row);
  });
}

export async function updateCategory(
  { id: tenantId }: TenantContext,
  id: string,
  data: UpdateCategoryData,
) {
  return serializable(async (tx) => {
    const current = await find(tx, tenantId, id);
    const parentId = data.parentId === undefined ? current.parentId : data.parentId || null;
    if (parentId) await assertParent(tx, tenantId, parentId, id);
    const name = data.name ?? current.name;
    const code = data.code ?? current.code;
    await assertUnique(tx, tenantId, { name, code, parentId }, id);

    const row = await tx.equipmentCategory.update({
      where: { tenantId_id: { tenantId, id } },
      data: {
        ...blankToNull({ description: data.description }),
        parentId,
        name,
        code,
        isActive: data.isActive,
      },
      include: withCount,
    });
    return toSummary(row);
  });
}

export async function deleteCategory({ id: tenantId }: TenantContext, id: string) {
  await serializable(async (tx) => {
    const category = await find(tx, tenantId, id);
    if (category._count.equipment > 0) {
      throw HttpError.conflict("Move its equipment to another category first");
    }
    if (await tx.equipmentCategory.count({ where: { tenantId, parentId: id } })) {
      throw HttpError.conflict("Move or delete its subcategories first");
    }
    await tx.equipmentCategory.delete({ where: { tenantId_id: { tenantId, id } } });
  });
}
