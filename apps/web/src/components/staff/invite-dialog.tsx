"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  inviteStaffSchema,
  SYSTEM_ROLES,
  type BranchDetail,
  type InvitationCreated,
  type InviteStaffData,
  type InviteStaffInput,
  type RoleKey,
} from "@rental/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { TextField } from "@/components/common/text-field";
import { announceInvitation } from "@/components/staff/invitation-notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api-client";
import { applyFieldErrors } from "@/lib/form-errors";

interface InviteDialogProps {
  roles: readonly RoleKey[];
  branches: BranchDetail[];
  onClose: () => void;
  onInvited: () => void;
}

export function InviteDialog({ roles, branches, onClose, onInvited }: InviteDialogProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteStaffInput, unknown, InviteStaffData>({
    resolver: zodResolver(inviteStaffSchema),
    defaultValues: {
      fullName: "",
      email: "",
      role: "staff",
      branchId: branches.find((branch) => branch.isDefault)?.id ?? "",
    },
  });
  const role = useWatch({ control, name: "role" });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api<InvitationCreated>("POST", "/tenants/current/invitations", values);
    if (result.success) {
      announceInvitation(result.data);
      onInvited();
      onClose();
    } else {
      applyFieldErrors(result, setError);
      setFailure(result.error.message);
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invite staff</DialogTitle>
          <DialogDescription>They get a link that works once and lasts 7 days.</DialogDescription>
        </DialogHeader>
        <form noValidate method="post" onSubmit={submit} className="space-y-4">
          {failure && <FormAlert tone="error">{failure}</FormAlert>}
          <TextField
            id="fullName"
            label="Full name"
            error={errors.fullName?.message}
            {...register("fullName")}
          />
          <TextField
            id="email"
            label="Email address"
            type="email"
            error={errors.email?.message}
            {...register("email")}
          />
          <FormField id="role" label="Role" error={errors.role?.message}>
            <NativeSelect {...fieldA11yProps("role", errors.role?.message)} {...register("role")}>
              {roles.map((key) => (
                <option key={key} value={key}>
                  {SYSTEM_ROLES[key].name}
                </option>
              ))}
            </NativeSelect>
            <p className="text-muted-foreground text-xs">{SYSTEM_ROLES[role].description}</p>
          </FormField>
          <FormField id="branchId" label="Assigned branch" error={errors.branchId?.message}>
            <NativeSelect
              {...fieldA11yProps("branchId", errors.branchId?.message)}
              {...register("branchId")}
            >
              <option value="">No specific branch</option>
              {branches
                .filter((branch) => branch.isActive)
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton size="default" pending={isSubmitting}>
              Send invitation
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
