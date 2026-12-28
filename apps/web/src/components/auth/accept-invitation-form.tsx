"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  resetPasswordFormSchema,
  type InvitationPreview,
  type ResetPasswordFormInput,
} from "@rental/shared";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-frame";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";

// The token travels in the URL fragment, which browsers never send to a server.
const readToken = () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

const incomplete = "This invitation link is incomplete. Open it again from your email.";

export function AcceptInvitationForm() {
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void api<InvitationPreview>("POST", "/invitations/lookup", { token }).then((result) => {
      if (result.success) setPreview(result.data);
      else setFailure(result.error.message);
    });
  }, [token]);

  if (!preview) {
    const problem = token === "" ? incomplete : failure;
    return (
      <>
        <AuthHeading overline="Invitation" title="Join your team" />
        {problem ? (
          <FormAlert tone="error">{problem}</FormAlert>
        ) : (
          <Skeleton className="h-40" aria-label="Checking your invitation" />
        )}
      </>
    );
  }

  return <JoinForm token={token!} preview={preview} />;
}

function JoinForm({ token, preview }: { token: string; preview: InvitationPreview }) {
  const { accountExists } = preview;
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormInput>({
    // An existing password is only checked by the server; a new one must meet the rules.
    resolver: accountExists ? undefined : zodResolver(resetPasswordFormSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const password = useWatch({ control, name: "password" });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api("POST", "/invitations/accept", { token, password: values.password });
    if (result.success) {
      window.location.assign("/dashboard");
      return;
    }
    const field = result.error.details?.find((detail) => detail.path === "body.password");
    if (field) setError("password", { message: field.message });
    else setFailure(result.error.message);
  });

  return (
    <>
      <AuthHeading
        overline="Invitation"
        title={`Join ${preview.companyName}`}
        description={`As ${preview.roleName}${preview.branchName ? ` at ${preview.branchName}` : ""}, using ${preview.email}.`}
      />
      <form noValidate method="post" onSubmit={submit} className="space-y-5">
        {failure && <FormAlert tone="error">{failure}</FormAlert>}
        {accountExists && (
          <FormAlert tone="info">
            You already have a Rental account. Enter its password to join.
          </FormAlert>
        )}
        <FormField
          id="password"
          label={accountExists ? "Your password" : "Choose a password"}
          error={errors.password?.message}
        >
          <PasswordInput
            autoComplete={accountExists ? "current-password" : "new-password"}
            {...fieldA11yProps("password", errors.password?.message)}
            {...register("password")}
          />
        </FormField>
        {accountExists ? (
          <Link href={"/forgot-password" as Route} className={authLinkClass}>
            Forgot your password?
          </Link>
        ) : (
          <>
            <PasswordChecklist value={password} />
            <FormField
              id="confirmPassword"
              label="Confirm password"
              error={errors.confirmPassword?.message}
            >
              <PasswordInput
                autoComplete="new-password"
                {...fieldA11yProps("confirmPassword", errors.confirmPassword?.message)}
                {...register("confirmPassword")}
              />
            </FormField>
          </>
        )}
        <SubmitButton pending={isSubmitting} className="w-full">
          Accept invitation
        </SubmitButton>
      </form>
    </>
  );
}
