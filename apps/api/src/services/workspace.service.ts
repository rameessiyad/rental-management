import { randomBytes } from "node:crypto";
import { ROLE_KEYS, SYSTEM_ROLES, type WorkspaceData } from "@rental/shared";
import { HttpError } from "../lib/http-error";
import type { Transaction } from "../lib/prisma";

function slugify(name: string) {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "company"}-${randomBytes(4).toString("hex")}`;
}

export async function resolveBusinessTypes(tx: Transaction, keys: string[], path: string) {
  const types = await tx.businessType.findMany({ where: { key: { in: keys }, isActive: true } });
  if (types.length !== keys.length) {
    throw HttpError.validation([{ path, message: "Unknown business type" }]);
  }
  return types;
}

/**
 * Creates a company, its first branch, its roles and the owner's membership. Must run
 * inside a transaction so a failure leaves nothing behind.
 */
export async function createWorkspace(tx: Transaction, userId: string, data: WorkspaceData) {
  const types = await resolveBusinessTypes(tx, data.businessTypes, "body.businessTypes");

  const tenant = await tx.tenant.create({
    data: {
      name: data.name,
      slug: slugify(data.name),
      country: data.country,
      currency: data.currency,
      contactPhone: data.contactPhone || null,
    },
  });
  const tenantId = tenant.id;

  await tx.branch.create({
    data: {
      tenantId,
      name: data.name,
      code: "MAIN",
      country: data.country,
      isDefault: true,
    },
  });
  await tx.tenantMembership.create({ data: { tenantId, userId } });
  await tx.tenantBusinessType.createMany({
    data: types.map((type) => ({ tenantId, businessTypeId: type.id })),
  });

  const roles = await tx.role.createManyAndReturn({
    data: ROLE_KEYS.map((key) => ({
      tenantId,
      key,
      name: SYSTEM_ROLES[key].name,
      description: SYSTEM_ROLES[key].description,
      isSystem: true,
    })),
  });

  const permissions = await tx.permission.findMany();
  const permissionIds = new Map(permissions.map((permission) => [permission.key, permission.id]));
  await tx.rolePermission.createMany({
    data: roles.flatMap((role) =>
      SYSTEM_ROLES[role.key as (typeof ROLE_KEYS)[number]].permissions.map((key) => {
        const permissionId = permissionIds.get(key);
        if (!permissionId) throw new Error(`Permission "${key}" is missing; run migrations`);
        return { tenantId, roleId: role.id, permissionId };
      }),
    ),
  });

  const owner = roles.find((role) => role.key === "owner")!;
  await tx.userRole.create({ data: { tenantId, userId, roleId: owner.id } });

  return tenant;
}
