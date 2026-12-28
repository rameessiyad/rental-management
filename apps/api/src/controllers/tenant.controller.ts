import type {
  InviteStaffData,
  MembershipStatus,
  RoleKey,
  UpdateTenantData,
  WorkspaceData,
} from "@rental/shared";
import type { Request, Response } from "express";
import { HttpError } from "../lib/http-error";
import { input } from "../lib/request";
import { authOf, tenantOf } from "../middleware/authenticate";
import { listTenants, loadAuthContext, toSessionContext } from "../services/context.service";
import * as invitations from "../services/invitation.service";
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

export async function setMemberBranch(_req: Request, res: Response) {
  const { body, params } = input<{ branchId: string | null }, { membershipId: string }>(res);
  await members.setBranch(tenantOf(res), params.membershipId, body.branchId);
  res.json({ success: true, data: null });
}

export async function setMemberStatus(_req: Request, res: Response) {
  const { body, params } = input<{ status: MembershipStatus }, { membershipId: string }>(res);
  await members.setStatus(tenantOf(res), params.membershipId, body.status);
  res.json({ success: true, data: null });
}

export async function listInvitations(_req: Request, res: Response) {
  res.json({ success: true, data: await invitations.listInvitations(tenantOf(res)) });
}

export async function invite(_req: Request, res: Response) {
  const data = input<InviteStaffData>(res).body;
  const created = await invitations.createInvitation(tenantOf(res), data);
  res.status(201).json({ success: true, data: created });
}

export async function revokeInvitation(_req: Request, res: Response) {
  const { params } = input<unknown, { invitationId: string }>(res);
  await invitations.revokeInvitation(tenantOf(res), params.invitationId);
  res.json({ success: true, data: null });
}

export async function businessTypes(_req: Request, res: Response) {
  res.json({ success: true, data: await tenants.listBusinessTypes() });
}
