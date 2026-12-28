"use client";

import { Permission, type BranchDetail } from "@rental/shared";
import { Building2, Eye, MoreHorizontal, Pencil, Plus, Power, Search, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { BranchFormDialog } from "@/components/branches/branch-form-dialog";
import { BranchStatusBadge, DefaultBadge } from "@/components/branches/branch-status";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api-client";
import { countryName, formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";

export function BranchesView() {
  const { tenant } = useSession();
  const { data: branches, error, reload } = useApi<BranchDetail[]>("/branches", { cached: true });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  // `undefined` is closed; `null` is the form for a new branch.
  const [editing, setEditing] = useState<BranchDetail | null | undefined>(undefined);
  const [viewing, setViewing] = useState<BranchDetail | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const canManage = tenant?.permissions.includes(Permission.BRANCH_MANAGE);
  const term = search.trim().toLowerCase();
  const visible = branches?.filter(
    (branch) =>
      (status === "all" || branch.isActive === (status === "active")) &&
      [branch.name, branch.code, branch.city, branch.contactPerson].some((value) =>
        value?.toLowerCase().includes(term),
      ),
  );

  async function change(path: string, body: unknown, message: string) {
    const result = await api("PATCH", path, body);
    if (result.success) toast.success(message);
    else toast.error(result.error.message);
    await reload();
  }

  const setActive = (branch: BranchDetail, isActive: boolean) =>
    change(
      `/branches/${branch.id}/status`,
      { isActive },
      `${branch.name} ${isActive ? "activated" : "deactivated"}`,
    );

  return (
    <PageContainer>
      <PageHeader
        title="Branches"
        description="Your locations and who to contact at each."
        actions={
          canManage && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              Add branch
            </Button>
          )
        }
      />

      {!branches || !visible ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : (
        <div className="panel min-w-0">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search branches"
                placeholder="Search by name, code, city or contact"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="sm:w-44">
              <NativeSelect
                aria-label="Filter by status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </NativeSelect>
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No branches match"
              description="Try a different search or status."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Contact person</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell className="font-bold">
                      <span className="flex items-center gap-2">
                        {branch.name}
                        {branch.isDefault && <DefaultBadge />}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">{branch.code}</TableCell>
                    <TableCell>{branch.contactPerson ?? "—"}</TableCell>
                    <TableCell>{branch.phone ?? "—"}</TableCell>
                    <TableCell>{branch.email ?? "—"}</TableCell>
                    <TableCell>{branch.city ?? "—"}</TableCell>
                    <TableCell>
                      <BranchStatusBadge active={branch.isActive} />
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Actions for ${branch.name}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onSelect={() => setViewing(branch)}>
                            <Eye />
                            View details
                          </DropdownMenuItem>
                          {canManage && (
                            <>
                              <DropdownMenuItem onSelect={() => setEditing(branch)}>
                                <Pencil />
                                Edit
                              </DropdownMenuItem>
                              {!branch.isDefault && branch.isActive && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    void change(
                                      `/branches/${branch.id}/default`,
                                      undefined,
                                      `${branch.name} is now the default branch`,
                                    )
                                  }
                                >
                                  <Star />
                                  Set as default
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onSelect={() =>
                                  branch.isActive
                                    ? setConfirmation({
                                        title: `Deactivate ${branch.name}?`,
                                        description:
                                          "It stays on record and can be activated again.",
                                        action: "Deactivate",
                                        run: () => setActive(branch, false),
                                      })
                                    : void setActive(branch, true)
                                }
                              >
                                <Power />
                                {branch.isActive ? "Deactivate" : "Activate"}
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {editing !== undefined && (
        <BranchFormDialog
          branch={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => void reload()}
        />
      )}

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>{viewing.name}</DialogTitle>
                <DialogDescription>Branch {viewing.code}</DialogDescription>
              </DialogHeader>
              <div className="flex gap-2">
                <BranchStatusBadge active={viewing.isActive} />
                {viewing.isDefault && <DefaultBadge />}
              </div>
              <DetailList
                items={[
                  ["Contact person", viewing.contactPerson],
                  ["Phone number", viewing.phone],
                  ["Email", viewing.email],
                  ["Address line 1", viewing.addressLine1],
                  ["Address line 2", viewing.addressLine2],
                  ["City", viewing.city],
                  ["State", viewing.state],
                  ["Country", countryName(viewing.country)],
                  ["Postal code", viewing.postalCode],
                  ["Added", formatDate(viewing.createdAt)],
                  ["Last updated", formatDate(viewing.updatedAt)],
                ]}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </PageContainer>
  );
}
