"use client";

import { Permission, type Incident, type IncidentPage } from "@rental/shared";
import { Search, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { TablePagination } from "@/components/common/table-pagination";
import { conditionLabels } from "@/components/fulfilment/inspection-form";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/intl";
import { formatMoney, maintenanceStatusLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";
import { useDebounced } from "@/lib/use-debounced";

function Estimates({
  record,
  onClose,
  onSaved,
}: {
  record: Incident;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState({
    repairCost: record.repairCost ?? "",
    replacementCost: record.replacementCost ?? "",
    potentialCharge: record.potentialCharge ?? "",
    internalRemarks: record.internalRemarks ?? "",
  });

  async function save() {
    const result = await api("PATCH", `/equipment-damage/${record.id}`, values);
    if (result.success) {
      toast.success("Saved");
      onSaved();
      onClose();
    } else {
      toast.error(result.error.details?.[0]?.message ?? result.error.message);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{record.equipmentName}</DialogTitle>
          <DialogDescription>
            Estimates kept for later billing. Nothing is charged to the customer.
          </DialogDescription>
        </DialogHeader>
        {(
          [
            ["repairCost", "Estimated repair cost"],
            ["replacementCost", "Replacement cost"],
            ["potentialCharge", "Possible charge to the customer"],
            ["internalRemarks", "Internal remarks"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="text-sm font-bold">
            {label}
            <Input
              className="mt-1"
              value={values[key]}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
            />
          </label>
        ))}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Records({ kind, search }: { kind: "damage" | "missing"; search: string }) {
  const { tenant } = useSession();
  const currency = useCurrency();
  const [page, setPage] = useState(1);
  const path = kind === "damage" ? "/equipment-damage" : "/missing-equipment";
  const query = new URLSearchParams({ page: String(page), search });
  const { data, error, reload } = useApi<IncidentPage>(`${path}?${query}`, { cached: true });
  const [editing, setEditing] = useState<Incident | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const has = (permission: Permission) => !!tenant?.permissions.includes(permission);

  if (!data) return <LoadState error={error} onRetry={() => void reload()} />;
  if (data.items.length === 0) {
    return (
      <div className="panel">
        <EmptyState
          icon={TriangleAlert}
          title={kind === "damage" ? "No damage recorded" : "Nothing missing"}
          description="Records come from return inspections."
        />
      </div>
    );
  }

  async function writeOff(record: Incident) {
    const result = await api("POST", `/missing-equipment/${record.id}/write-off`);
    if (result.success) toast.success("Written off");
    else toast.error(result.error.message);
    await reload();
  }

  return (
    <div className="space-y-3">
      {data.items.map((record) => (
        <div key={record.id} className="panel flex flex-wrap justify-between gap-4 p-4">
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-bold">
              {record.quantity} × {record.equipmentName}
              {record.unit && ` · ${record.unit.assetNumber}`}
            </p>
            <p>
              {[
                conditionLabels[record.condition],
                record.remarks,
                record.missingAccessories && `missing ${record.missingAccessories}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-muted-foreground text-xs">
              {record.customerName} ·{" "}
              <Link className="underline" href={`/rental-orders/${record.orderId}` as Route}>
                {record.orderNumber}
              </Link>{" "}
              ·{" "}
              <Link className="underline" href={`/returns/${record.returnId}` as Route}>
                {record.returnNumber}
              </Link>{" "}
              · {formatDate(record.reportedAt)}
            </p>
            <p className="text-muted-foreground text-xs">
              {(
                [
                  ["Repair", record.repairCost],
                  ["Replacement", record.replacementCost],
                  ["Possible charge", record.potentialCharge],
                ] as const
              )
                .filter(([, value]) => value)
                .map(([label, value]) => `${label}: ${formatMoney(value, currency)}`)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <span className="bg-secondary rounded-md px-2 py-1 text-xs font-bold">
              {record.resolution === "OPEN"
                ? `${record.openQuantity} outstanding`
                : record.resolution === "RECOVERED"
                  ? "Recovered"
                  : record.resolution === "WRITTEN_OFF"
                    ? "Written off"
                    : record.repairStatus
                      ? `Repair: ${maintenanceStatusLabels[record.repairStatus].toLowerCase()}`
                      : "Recorded"}
            </span>
            {has(Permission.RETURN_MANAGE) && (
              <Button variant="outline" size="sm" onClick={() => setEditing(record)}>
                Estimates
              </Button>
            )}
            {record.resolution === "OPEN" && has(Permission.INVENTORY_ADJUST) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setConfirmation({
                    title: "Write off as lost?",
                    description:
                      "The equipment is removed from your stock and no longer keeps the order open. This cannot be undone.",
                    action: "Write off",
                    run: () => writeOff(record),
                  })
                }
              >
                Write off
              </Button>
            )}
          </div>
        </div>
      ))}
      <TablePagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        onPageChange={setPage}
      />
      {editing && (
        <Estimates
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={() => void reload()}
        />
      )}
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

export function IncidentsView() {
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  return (
    <PageContainer>
      <PageHeader
        title="Damage & Missing"
        description="What came back broken or did not come back. Repairs are tracked under Maintenance."
      />
      <div className="relative max-w-md">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          type="search"
          aria-label="Search records"
          placeholder="Equipment, customer, order or return"
          className="pl-9"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <Tabs defaultValue="damage">
        <TabsList>
          <TabsTrigger value="damage">Damage</TabsTrigger>
          <TabsTrigger value="missing">Missing</TabsTrigger>
        </TabsList>
        {(["damage", "missing"] as const).map((kind) => (
          <TabsContent key={kind} value={kind}>
            <Records key={term} kind={kind} search={term} />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
