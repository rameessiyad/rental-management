import type { BranchData, UpdateBranchData } from "@rental/shared";
import type { Request, Response } from "express";
import { input } from "../lib/request";
import { tenantOf } from "../middleware/authenticate";
import * as branches from "../services/branch.service";

type Params = { id: string };

export async function list(_req: Request, res: Response) {
  res.json({ success: true, data: await branches.listBranches(tenantOf(res)) });
}

export async function detail(_req: Request, res: Response) {
  const { id } = input<unknown, Params>(res).params;
  res.json({ success: true, data: await branches.getBranch(tenantOf(res), id) });
}

export async function create(_req: Request, res: Response) {
  const data = input<BranchData>(res).body;
  res.status(201).json({ success: true, data: await branches.createBranch(tenantOf(res), data) });
}

/** Also serves the status route: its body is a subset of an update. */
export async function update(_req: Request, res: Response) {
  const { body, params } = input<UpdateBranchData, Params>(res);
  res.json({ success: true, data: await branches.updateBranch(tenantOf(res), params.id, body) });
}

export async function makeDefault(_req: Request, res: Response) {
  const { id } = input<unknown, Params>(res).params;
  const data = await branches.updateBranch(tenantOf(res), id, { isDefault: true });
  res.json({ success: true, data });
}
