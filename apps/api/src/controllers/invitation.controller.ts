import type { AcceptInvitationData } from "@rental/shared";
import type { Request, Response } from "express";
import { input } from "../lib/request";
import * as invitations from "../services/invitation.service";
import { respondSignedIn } from "./auth.controller";

export async function lookup(_req: Request, res: Response) {
  const { token } = input<{ token: string }>(res).body;
  res.json({ success: true, data: await invitations.previewInvitation(token) });
}

export async function accept(req: Request, res: Response) {
  const data = input<AcceptInvitationData>(res).body;
  const { userId, issued } = await invitations.acceptInvitation(data, req.get("user-agent"));
  await respondSignedIn(res, 200, userId, issued);
}
