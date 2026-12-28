"use client";

import {
  Permission,
  ROLE_KEYS,
  SYSTEM_ROLES,
  type BranchDetail,
  type InvitationCreated,
  type InvitationSummary,
  type MemberSummary,
  type RoleKey,
} from "@rental/shared";
import {
  CircleCheck,
  CirclePause,
  Clock,
  Eye,
  MapPin,
  MoreHorizontal,
  Power,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { StatusBadge } from "@/components/common/status-badge";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ChoiceDialog, type Choice } from "@/components/staff/choice-dialog";
import { announceInvitation } from "@/components/staff/invitation-notice";
import { InviteDialog } from "@/components/staff/invite-dialog";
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
import { api, type ApiResult } from "@/lib/api-client";
import { formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";

/** A member or an open invitation: the list shows both. */
type Person = {
  id: string;
  fullName: string;
  email: string;
  role: RoleKey | null;
  branchId: string | null;
  branchName: string | null;
  since: string;
} & (
  | { kind: "member"; userId: string; status: "active" | "suspended" }
  | { kind: "invitation"; status: "pending" | "expired"; invitedBy: string; expiresAt: string }
);

const statuses = {
  active: { label: "Active", tone: "success", icon: CircleCheck },
  suspended: { label: "Deactivated", tone: "neutral", icon: CirclePause },
  pending: { label: "Pending", tone: "warning", icon: Clock },
  expired: { label: "Expired", tone: "danger", icon: TriangleAlert },
} as const;

const roleName = (role: RoleKey | null) => (role ? SYSTEM_ROLES[role].name : "No role");

const Status = ({ status }: { status: Person["status"] }) => (
  <StatusBadge tone={statuses[status].tone} icon={statuses[status].icon}>
    {statuses[status].label}
  </StatusBadge>
);

export function StaffView() {
  const { tenant } = useSession();
  const canRead = tenant?.permissions.includes(Permission.MEMBER_READ);

  return (
    <PageContainer>
      {canRead ? (
        <Team />
      ) : (
        <>
          <PageHeader title="Staff & roles" />
          <EmptyState
            icon={ShieldCheck}
            title="You don’t have access to staff"
            description="Ask an owner or admin of your company if you need it."
          />
        </>
      )}
    </PageContainer>
  );
}

function Team() {
  const { tenant, user } = useSession();
  const members = useApi<MemberSummary[]>("/tenants/current/members", { cached: true });
  const invitations = useApi<InvitationSummary[]>("/tenants/current/invitations", { cached: true });
  const branches = useApi<BranchDetail[]>("/branches", { cached: true });
  const [filters, setFilters] = useState({ search: "", role: "", branch: "", status: "" });
  const [inviting, setInviting] = useState(false);
  const [viewing, setViewing] = useState<Person | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  // These only decide what is offered. The API enforces the same rules on every request.
  const actorRole = tenant?.role ?? null;
  const can = (permission: Permission) => Boolean(tenant?.permissions.includes(permission));
  const grantable = ROLE_KEYS.filter(
    (role) =>
      (actorRole === "owner" || role !== "owner") && SYSTEM_ROLES[role].permissions.every(can),
  );
  const outranks = (role: RoleKey | null) =>
    actorRole === "owner" ||
    (actorRole !== null && SYSTEM_ROLES[actorRole].rank > (role ? SYSTEM_ROLES[role].rank : 0));

  const reload = () => Promise.all([members.reload(), invitations.reload()]);
  const loaded = members.data && invitations.data && branches.data;

  const people: Person[] = [
    ...(members.data ?? []).map((member): Person => ({
      kind: "member",
      id: member.membershipId,
      userId: member.userId,
      fullName: member.fullName,
      email: member.email,
      role: member.role,
      branchId: member.branchId,
      branchName: member.branchName,
      since: member.joinedAt,
      status: member.status === "ACTIVE" ? "active" : "suspended",
    })),
    ...(invitations.data ?? []).map((invitation): Person => ({
      kind: "invitation",
      id: invitation.id,
      fullName: invitation.fullName,
      email: invitation.email,
      role: invitation.role,
      branchId: invitation.branchId,
      branchName: invitation.branchName,
      since: invitation.createdAt,
      status: invitation.expired ? "expired" : "pending",
      invitedBy: invitation.invitedBy,
      expiresAt: invitation.expiresAt,
    })),
  ];

  const term = filters.search.trim().toLowerCase();
  const visible = people.filter(
    (person) =>
      `${person.fullName} ${person.email}`.toLowerCase().includes(term) &&
      (!filters.role || person.role === filters.role) &&
      (!filters.branch || person.branchId === filters.branch) &&
      (!filters.status || person.status === filters.status),
  );

  async function done(result: ApiResult<unknown>, message: string) {
    if (result.success) toast.success(message);
    else toast.error(result.error.message);
    await reload();
  }

  const base = "/tenants/current";

  const editRole = (person: Person) =>
    setChoice({
      title: "Edit role",
      description: `What ${person.fullName} may do in this company.`,
      label: "Role",
      value: person.role ?? "staff",
      options: grantable.map((role) => [role, SYSTEM_ROLES[role].name]),
      save: async (role) =>
        done(await api("PUT", `${base}/members/${person.id}/role`, { role }), "Role updated"),
    });

  const editBranch = (person: Person) =>
    setChoice({
      title: "Change branch",
      description: `Where ${person.fullName} works.`,
      label: "Assigned branch",
      value: person.branchId ?? "none",
      options: [
        ["none", "No specific branch"],
        ...(branches.data ?? [])
          .filter((branch) => branch.isActive || branch.id === person.branchId)
          .map((branch): [string, string] => [branch.id, branch.name]),
      ],
      save: async (id) =>
        done(
          await api("PATCH", `${base}/members/${person.id}/branch`, {
            branchId: id === "none" ? null : id,
          }),
          "Branch updated",
        ),
    });

  const setStatus = async (person: Person, status: "ACTIVE" | "SUSPENDED") =>
    done(
      await api("PATCH", `${base}/members/${person.id}/status`, { status }),
      `${person.fullName} ${status === "ACTIVE" ? "activated" : "deactivated"}`,
    );

  async function resend(person: Person) {
    const result = await api<InvitationCreated>("POST", `${base}/invitations`, {
      fullName: person.fullName,
      email: person.email,
      role: person.role,
      branchId: branches.data?.find((b) => b.id === person.branchId && b.isActive)?.id ?? "",
    });
    if (result.success) announceInvitation(result.data);
    else toast.error(result.error.message);
    await reload();
  }

  function actions(person: Person) {
    const items = [
      <DropdownMenuItem key="view" onSelect={() => setViewing(person)}>
        <Eye />
        View details
      </DropdownMenuItem>,
    ];

    if (person.kind === "invitation") {
      if (can(Permission.MEMBER_MANAGE) && person.role && grantable.includes(person.role)) {
        items.push(
          <DropdownMenuItem key="resend" onSelect={() => void resend(person)}>
            <Send />
            Resend with new link
          </DropdownMenuItem>,
          <DropdownMenuItem
            key="revoke"
            onSelect={() =>
              setConfirmation({
                title: "Revoke invitation?",
                description: `The link sent to ${person.email} will stop working.`,
                action: "Revoke",
                run: async () =>
                  done(
                    await api("POST", `${base}/invitations/${person.id}/revoke`),
                    "Invitation revoked",
                  ),
              })
            }
          >
            <Trash2 />
            Revoke
          </DropdownMenuItem>,
        );
      }
      return items;
    }

    const self = person.userId === user.id;
    const manageable = !self && outranks(person.role);
    if (manageable && can(Permission.ROLE_ASSIGN)) {
      items.push(
        <DropdownMenuItem key="role" onSelect={() => editRole(person)}>
          <ShieldCheck />
          Edit role
        </DropdownMenuItem>,
      );
    }
    if (can(Permission.MEMBER_MANAGE) && (manageable || (self && actorRole === "owner"))) {
      items.push(
        <DropdownMenuItem key="branch" onSelect={() => editBranch(person)}>
          <MapPin />
          Change branch
        </DropdownMenuItem>,
      );
    }
    if (can(Permission.MEMBER_MANAGE) && manageable) {
      items.push(
        <DropdownMenuItem
          key="status"
          onSelect={() =>
            person.status === "active"
              ? setConfirmation({
                  title: `Deactivate ${person.fullName}?`,
                  description: "They lose access to this company immediately.",
                  action: "Deactivate",
                  run: () => setStatus(person, "SUSPENDED"),
                })
              : void setStatus(person, "ACTIVE")
          }
        >
          <Power />
          {person.status === "active" ? "Deactivate" : "Activate"}
        </DropdownMenuItem>,
      );
    }
    return items;
  }

  const filter = (
    key: "role" | "branch" | "status",
    label: string,
    options: [string, string][],
  ) => (
    <div className="lg:w-44">
      <NativeSelect
        aria-label={`Filter by ${key}`}
        value={filters[key]}
        onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}
      >
        <option value="">{label}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </NativeSelect>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Staff & roles"
        description="Who can sign in to your company, and what they may do."
        actions={
          can(Permission.MEMBER_MANAGE) &&
          loaded && (
            <Button onClick={() => setInviting(true)}>
              <UserPlus />
              Invite staff
            </Button>
          )
        }
      />

      {!loaded ? (
        <LoadState
          error={members.error ?? invitations.error ?? branches.error}
          onRetry={() => {
            void reload();
            void branches.reload();
          }}
        />
      ) : (
        <div className="panel min-w-0">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-3 lg:flex">
            <div className="relative sm:col-span-3 lg:flex-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search staff"
                placeholder="Search by name or email"
                className="pl-9"
                value={filters.search}
                onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              />
            </div>
            {filter(
              "role",
              "All roles",
              ROLE_KEYS.map((role) => [role, SYSTEM_ROLES[role].name]),
            )}
            {filter(
              "branch",
              "All branches",
              branches.data!.map((branch) => [branch.id, branch.name]),
            )}
            {filter(
              "status",
              "All statuses",
              Object.entries(statuses).map(([key, { label }]) => [key, label]),
            )}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No one matches"
              description="Try a different search or filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Membership</TableHead>
                  <TableHead>Invitation</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell className="font-bold">
                      {person.fullName}
                      {person.kind === "member" && person.userId === user.id && (
                        <span className="text-muted-foreground font-normal"> (you)</span>
                      )}
                    </TableCell>
                    <TableCell>{person.email}</TableCell>
                    <TableCell>{roleName(person.role)}</TableCell>
                    <TableCell>{person.branchName ?? "—"}</TableCell>
                    <TableCell>
                      {person.kind === "member" ? <Status status={person.status} /> : "—"}
                    </TableCell>
                    <TableCell>
                      {person.kind === "invitation" ? <Status status={person.status} /> : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Actions for ${person.fullName}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          {actions(person)}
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

      {inviting && branches.data && (
        <InviteDialog
          roles={grantable}
          branches={branches.data}
          onClose={() => setInviting(false)}
          onInvited={() => void reload()}
        />
      )}
      {choice && <ChoiceDialog choice={choice} onClose={() => setChoice(null)} />}

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>{viewing.fullName}</DialogTitle>
                <DialogDescription>{viewing.email}</DialogDescription>
              </DialogHeader>
              <DetailList
                items={[
                  ["Role", roleName(viewing.role)],
                  ["Assigned branch", viewing.branchName],
                  ["Status", <Status key="status" status={viewing.status} />],
                  ...(viewing.kind === "member"
                    ? ([["Joined", formatDate(viewing.since)]] as [string, string][])
                    : ([
                        ["Invited by", viewing.invitedBy],
                        ["Invited", formatDate(viewing.since)],
                        ["Expires", formatDate(viewing.expiresAt)],
                      ] as [string, string][])),
                ]}
              />
              {viewing.role && (
                <p className="text-muted-foreground text-sm">
                  {SYSTEM_ROLES[viewing.role].description}.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}
