import type { TenantProfile, UpdateTenantData, WorkspaceData } from "@rental/shared";
import { HttpError } from "../lib/http-error";
import { db } from "../lib/prisma";
import { usableMembership, type TenantContext } from "./context.service";
import { createWorkspace, resolveBusinessTypes } from "./workspace.service";

// Every query here filters by `tenantId` from the authenticated session.

export async function getTenantProfile({ id }: TenantContext): Promise<TenantProfile> {
  const tenant = await db().tenant.findUniqueOrThrow({
    where: { id },
    include: {
      branches: { orderBy: { createdAt: "asc" } },
      businessTypes: { include: { businessType: true } },
    },
  });
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    country: tenant.country,
    currency: tenant.currency,
    contactPhone: tenant.contactPhone,
    businessTypes: tenant.businessTypes.map(({ businessType }) => businessType.key),
    branches: tenant.branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      code: branch.code,
      isActive: branch.isActive,
    })),
  };
}

export async function updateTenant(context: TenantContext, data: UpdateTenantData) {
  const { businessTypes, contactPhone, ...fields } = data;
  await db().$transaction(async (tx) => {
    await tx.tenant.update({
      where: { id: context.id },
      data: {
        ...fields,
        ...(contactPhone === undefined ? {} : { contactPhone: contactPhone || null }),
      },
    });
    if (businessTypes) {
      const types = await resolveBusinessTypes(tx, businessTypes, "body.businessTypes");
      await tx.tenantBusinessType.deleteMany({ where: { tenantId: context.id } });
      await tx.tenantBusinessType.createMany({
        data: types.map((type) => ({ tenantId: context.id, businessTypeId: type.id })),
      });
    }
  });
  return getTenantProfile(context);
}

/** An existing user creating a(nother) company, which becomes their active one. */
export async function createTenant(userId: string, sessionId: string, data: WorkspaceData) {
  await db().$transaction(async (tx) => {
    const tenant = await createWorkspace(tx, userId, data);
    await tx.session.update({ where: { id: sessionId }, data: { activeTenantId: tenant.id } });
  });
}

export async function switchTenant(userId: string, sessionId: string, tenantId: string) {
  const membership = await db().tenantMembership.findFirst({
    where: { userId, tenantId, ...usableMembership },
    select: { tenantId: true },
  });
  // The same answer for "no such company" and "not yours".
  if (!membership) throw HttpError.forbidden("You do not have access to that company");

  await db().session.update({
    where: { id: sessionId },
    data: { activeTenantId: membership.tenantId },
  });
}

export async function listBusinessTypes() {
  return db().businessType.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: { key: true, name: true, description: true },
  });
}
