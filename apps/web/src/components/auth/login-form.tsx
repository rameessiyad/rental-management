"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginData, type LoginInput, type SessionContext } from "@rental/shared";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { authLinkClass } from "@/components/auth/auth-frame";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, safeNextPath } from "@/lib/api-client";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [failure, setFailure] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput, unknown, LoginData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember: false },
  });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api<SessionContext>("POST", "/auth/login", values);
    if (!result.success) {
      setFailure(result.error.message);
      return;
    }
    setRedirecting(true);
    // A full load, so nothing from a previous session survives.
    window.location.assign(safeNextPath(next));
  });

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-5">
      {notice && !failure && <FormAlert tone="info">{notice}</FormAlert>}
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <FormField id="email" label="Work email" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...fieldA11yProps("email", errors.email?.message)}
          {...register("email")}
        />
      </FormField>

      <FormField id="password" label="Password" error={errors.password?.message}>
        <PasswordInput
          autoComplete="current-password"
          placeholder="Enter your password"
          {...fieldA11yProps("password", errors.password?.message)}
          {...register("password")}
        />
      </FormField>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="remember"
            render={({ field }) => (
              <Checkbox
                id="remember"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            )}
          />
          <Label htmlFor="remember" className="text-muted-foreground font-medium">
            Remember me
          </Label>
        </div>
        <Link href={"/forgot-password" as Route} className={`${authLinkClass} text-sm`}>
          Forgot password?
        </Link>
      </div>

      <SubmitButton pending={isSubmitting || redirecting} className="w-full">
        Sign in
      </SubmitButton>

      <p className="text-muted-foreground text-center text-sm">
        New to Rental?{" "}
        <Link href={"/register" as Route} className={authLinkClass}>
          Create your workspace
        </Link>
      </p>
    </form>
  );
}
