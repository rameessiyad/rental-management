import type { RoleKey, UpdateTenantData, WorkspaceData } from "@rental/shared";
import type { Request, Response } from "express";
import { HttpError } from "../lib/http-error";
import { input } from "../lib/request";
import { authOf, tenantOf } from "../middleware/authenticate";
import { listTenants, loadAuthContext, toSessionContext } from "../services/context.service";
import * as members from "../services/member.service";
import * as tenants from "../services/tenant.service";

/** The session context after the active company changed. */
async function respondWithContext(res: Response, status: number) {
  const { user, sessionId } = authOf(res);
  const context = await loadAuthContext(user.id, sessionId);
  if (!context) throw HttpError.unauthenticated();
  res.status(status).json({ success: true, data: await toSessionContext(context) });
}

export async function create(_req: Request, res: Response) {
  const { user, sessionId } = authOf(res);
  await tenants.createTenant(user.id, sessionId, input<WorkspaceData>(res).body);
  await respondWithContext(res, 201);
}

export async function list(_req: Request, res: Response) {
  res.json({ success: true, data: await listTenants(authOf(res).user.id) });
}

export async function current(_req: Request, res: Response) {
  res.json({ success: true, data: await tenants.getTenantProfile(tenantOf(res)) });
}

export async function update(_req: Request, res: Response) {
  const data = input<UpdateTenantData>(res).body;
  res.json({ success: true, data: await tenants.updateTenant(tenantOf(res), data) });
}

export async function switchActive(_req: Request, res: Response) {
  const { user, sessionId } = authOf(res);
  await tenants.switchTenant(user.id, sessionId, input<{ tenantId: string }>(res).body.tenantId);
  await respondWithContext(res, 200);
}

export async function listMembers(_req: Request, res: Response) {
  res.json({ success: true, data: await members.listMembers(tenantOf(res)) });
}

export async function listRoles(_req: Request, res: Response) {
  res.json({ success: true, data: await members.listRoles(tenantOf(res)) });
}

export async function assignRole(_req: Request, res: Response) {
  const { body, params } = input<{ role: RoleKey }, { membershipId: string }>(res);
  await members.assignRole(tenantOf(res), params.membershipId, body.role);
  res.json({ success: true, data: null });
}

export async function businessTypes(_req: Request, res: Response) {
  res.json({ success: true, data: await tenants.listBusinessTypes() });
}
