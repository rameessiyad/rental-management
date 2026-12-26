"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { resetPasswordFormSchema, type ResetPasswordFormInput } from "@rental/shared";
import type { Route } from "next";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-frame";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { api } from "@/lib/api-client";

// The token travels in the URL fragment, which browsers never send to a server.
const readToken = () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export function ResetPasswordForm() {
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormInput>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const password = useWatch({ control, name: "password" });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api("POST", "/auth/reset-password", { token, ...values });
    if (result.success) window.location.assign("/login?reset=1");
    else setFailure(result.error.message);
  });

  return (
    <>
      <AuthHeading
        overline="Password help"
        title="Choose a new password"
        description="You’ll be signed out on every device."
      />
      {token === "" ? (
        <FormAlert tone="error">
          This reset link is incomplete.{" "}
          <Link href={"/forgot-password" as Route} className={authLinkClass}>
            Request a new one
          </Link>
        </FormAlert>
      ) : (
        <form noValidate method="post" onSubmit={submit} className="space-y-5">
          {failure && (
            <FormAlert tone="error">
              {failure}.{" "}
              <Link href={"/forgot-password" as Route} className={authLinkClass}>
                Request a new link
              </Link>
            </FormAlert>
          )}
          <FormField id="password" label="New password" error={errors.password?.message}>
            <PasswordInput
              autoComplete="new-password"
              {...fieldA11yProps("password", errors.password?.message)}
              {...register("password")}
            />
          </FormField>
          <PasswordChecklist value={password} />
          <FormField
            id="confirmPassword"
            label="Confirm new password"
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              autoComplete="new-password"
              {...fieldA11yProps("confirmPassword", errors.confirmPassword?.message)}
              {...register("confirmPassword")}
            />
          </FormField>
          <SubmitButton pending={isSubmitting} disabled={!token || isSubmitting} className="w-full">
            Set new password
          </SubmitButton>
        </form>
      )}
    </>
  );
}
