"use client";

import { Permission, type CategorySummary } from "@rental/shared";
import { Eye, Pencil, Plus, Power, Search, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { ActiveBadge } from "@/components/inventory/badges";
import { CategoryDialog } from "@/components/inventory/category-dialog";
import { RowMenu } from "@/components/inventory/row-menu";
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
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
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
import { formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";

/** Parents followed by their children, with how deep each one sits. */
function asTree(all: CategorySummary[], parentId: string | null = null, depth = 0) {
  return all
    .filter((category) => category.parentId === parentId)
    .flatMap((category): { category: CategorySummary; depth: number }[] => [
      { category, depth },
      ...asTree(all, category.id, depth + 1),
    ]);
}

export function CategoriesView() {
  const { tenant } = useSession();
  const { data, error, reload } = useApi<CategorySummary[]>("/equipment-categories", {
    cached: true,
  });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CategorySummary | null | undefined>(undefined);
  const [viewing, setViewing] = useState<CategorySummary | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const canManage = tenant?.permissions.includes(Permission.EQUIPMENT_MANAGE);
  const term = search.trim().toLowerCase();
  const rows = asTree(data ?? []).filter(({ category }) =>
    `${category.name} ${category.code}`.toLowerCase().includes(term),
  );
  const nameOf = (id: string | null) => data?.find((category) => category.id === id)?.name;
  const descendants = new Set(
    editing ? asTree(data ?? [], editing.id).map((r) => r.category.id) : [],
  );

  async function setActive(category: CategorySummary, isActive: boolean) {
    const result = await api("PATCH", `/equipment-categories/${category.id}`, { isActive });
    if (result.success) toast.success(`${category.name} ${isActive ? "activated" : "deactivated"}`);
    else toast.error(result.error.message);
    await reload();
  }

  async function remove(category: CategorySummary) {
    const result = await api("DELETE", `/equipment-categories/${category.id}`);
    if (result.success) toast.success("Category deleted");
    else toast.error(result.error.message);
    await reload();
  }

  return (
    <PageContainer>
      <PageHeader
        title="Categories"
        description="How your equipment is organised."
        actions={
          canManage && (
            <Button onClick={() => setEditing(null)}>
              <Plus />
              Add category
            </Button>
          )
        }
      />

      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : data.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Tags}
            title="No categories yet"
            description="Create your first category, then add equipment to it."
          />
        </div>
      ) : (
        <div className="panel min-w-0">
          <div className="border-b p-4">
            <div className="relative max-w-md">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search categories"
                placeholder="Search by name or code"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ category, depth }) => (
                <TableRow key={category.id}>
                  <TableCell className="font-bold">
                    <span style={{ paddingLeft: `${depth * 1.25}rem` }}>
                      {depth > 0 && <span className="text-muted-foreground">↳ </span>}
                      {category.name}
                    </span>
                  </TableCell>
                  <TableCell>{category.code}</TableCell>
                  <TableCell className="tabular-nums">{category.equipmentCount}</TableCell>
                  <TableCell>
                    <ActiveBadge active={category.isActive} />
                  </TableCell>
                  <TableCell>{formatDate(category.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <RowMenu label={category.name}>
                      <DropdownMenuItem onSelect={() => setViewing(category)}>
                        <Eye />
                        View details
                      </DropdownMenuItem>
                      {canManage && (
                        <>
                          <DropdownMenuItem onSelect={() => setEditing(category)}>
                            <Pencil />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => void setActive(category, !category.isActive)}
                          >
                            <Power />
                            {category.isActive ? "Deactivate" : "Activate"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              setConfirmation({
                                title: `Delete ${category.name}?`,
                                description:
                                  "Only a category with no equipment and no subcategories can be deleted.",
                                action: "Delete",
                                run: () => remove(category),
                              })
                            }
                          >
                            <Trash2 />
                            Delete
                          </DropdownMenuItem>
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length === 0 && (
            <EmptyState
              size="compact"
              icon={Search}
              title="No matches"
              description="Try another search."
            />
          )}
        </div>
      )}

      {editing !== undefined && (
        <CategoryDialog
          category={editing}
          parents={(data ?? []).filter(
            (category) => category.id !== editing?.id && !descendants.has(category.id),
          )}
          onClose={() => setEditing(undefined)}
          onSaved={() => void reload()}
        />
      )}
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>{viewing.name}</DialogTitle>
                <DialogDescription>Category {viewing.code}</DialogDescription>
              </DialogHeader>
              <DetailList
                items={[
                  ["Parent category", nameOf(viewing.parentId)],
                  ["Equipment", String(viewing.equipmentCount)],
                  ["Status", <ActiveBadge key="status" active={viewing.isActive} />],
                  ["Created", formatDate(viewing.createdAt)],
                  ["Description", viewing.description],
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
