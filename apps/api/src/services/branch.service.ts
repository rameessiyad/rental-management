import type { BranchData, BranchDetail, UpdateBranchData } from "@rental/shared";
import type { Branch } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { blankToNull } from "../lib/values";
import type { TenantContext } from "./context.service";

// Every query here filters by `tenantId` from the authenticated session.

function toDetail(branch: Branch): BranchDetail {
  return {
    id: branch.id,
    name: branch.name,
    code: branch.code,
    isActive: branch.isActive,
    isDefault: branch.isDefault,
    contactPerson: branch.contactPerson,
    phone: branch.phone,
    email: branch.email,
    addressLine1: branch.addressLine1,
    addressLine2: branch.addressLine2,
    city: branch.city,
    state: branch.state,
    country: branch.country,
    postalCode: branch.postalCode,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

async function findBranch(tx: Transaction, tenantId: string, id: string) {
  const branch = await tx.branch.findFirst({ where: { id, tenantId } });
  // Another company's branch is indistinguishable from one that does not exist.
  if (!branch) throw HttpError.notFound("Branch not found");
  return branch;
}

const invalid = (field: string, message: string) =>
  HttpError.conflict(message, [{ path: `body.${field}`, message }]);

async function assertCodeFree(tx: Transaction, tenantId: string, code: string, id?: string) {
  const clash = await tx.branch.findFirst({
    where: { tenantId, code: { equals: code, mode: "insensitive" }, NOT: id ? { id } : undefined },
    select: { id: true },
  });
  if (clash) throw invalid("code", "Another branch already uses this code");
}

const clearDefault = (tx: Transaction, tenantId: string) =>
  tx.branch.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });

/** Serializable, so concurrent edits cannot leave no active or no default branch. */
const serializable = <T>(work: (tx: Transaction) => Promise<T>) =>
  db().$transaction(work, { isolationLevel: "Serializable" });

export async function listBranches({ id: tenantId }: TenantContext) {
  const branches = await db().branch.findMany({
    where: { tenantId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
  return branches.map(toDetail);
}

export async function getBranch({ id: tenantId }: TenantContext, id: string) {
  return toDetail(await findBranch(db(), tenantId, id));
}

export async function createBranch({ id: tenantId }: TenantContext, data: BranchData) {
  const { isDefault = false, isActive = true, name, code, ...optional } = data;
  if (isDefault && !isActive) throw invalid("isDefault", "The default branch must be active");

  return serializable(async (tx) => {
    await assertCodeFree(tx, tenantId, code);
    if (isDefault) await clearDefault(tx, tenantId);
    const branch = await tx.branch.create({
      data: { ...blankToNull(optional), name, code, isDefault, isActive, tenantId },
    });
    return toDetail(branch);
  });
}

/** The single write path, so the status and default rules hold however they are reached. */
export async function updateBranch(
  { id: tenantId }: TenantContext,
  id: string,
  data: UpdateBranchData,
) {
  return serializable(async (tx) => {
    const current = await findBranch(tx, tenantId, id);
    const isActive = data.isActive ?? current.isActive;
    const isDefault = data.isDefault ?? current.isDefault;

    if (current.isActive && !isActive) {
      const others = await tx.branch.count({ where: { tenantId, isActive: true, NOT: { id } } });
      if (others === 0) throw invalid("isActive", "A company needs at least one active branch");
    }
    if (current.isDefault && !isDefault) {
      throw invalid("isDefault", "Set another branch as default instead");
    }
    if (isDefault && !isActive) {
      throw invalid(
        current.isDefault ? "isActive" : "isDefault",
        current.isDefault
          ? "Set another branch as default before deactivating this one"
          : "The default branch must be active",
      );
    }
    if (data.code) await assertCodeFree(tx, tenantId, data.code, id);
    if (isDefault && !current.isDefault) await clearDefault(tx, tenantId);

    // The two flags were resolved above; the rest is written as given.
    const { name, code, ...optional } = { ...data, isActive: undefined, isDefault: undefined };
    const branch = await tx.branch.update({
      // The tenant is repeated in the write itself, not only in the check above.
      where: { tenantId_id: { tenantId, id } },
      data: { ...blankToNull(optional), name, code, isActive, isDefault },
    });
    return toDetail(branch);
  });
}
