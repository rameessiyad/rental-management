"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput } from "@rental/shared";
import { Eye, EyeOff, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember: false },
  });

  const PasswordIcon = showPassword ? EyeOff : Eye;

  return (
    <form noValidate onSubmit={handleSubmit(() => setShowNotice(true))} className="space-y-5">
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
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            className="pr-11"
            {...fieldA11yProps("password", errors.password?.message)}
            {...register("password")}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground absolute top-1/2 right-1.5 -translate-y-1/2 active:not-aria-[haspopup]:-translate-y-1/2"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            <PasswordIcon />
          </Button>
        </div>
      </FormField>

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
        <Label htmlFor="remember" className="text-muted-foreground font-normal">
          Keep me signed in
        </Label>
      </div>

      <Button type="submit" size="lg" className="w-full">
        Sign in
      </Button>

      {showNotice && (
        <div
          role="status"
          className="bg-primary-soft text-primary-soft-foreground flex gap-3 rounded-lg p-3 text-sm"
        >
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Sign-in isn’t available yet; authentication arrives in the next phase. Your details were
            not sent anywhere.
          </p>
        </div>
      )}

      <p className="text-muted-foreground text-center text-sm">
        Just looking?{" "}
        <Link
          href="/dashboard"
          className="text-primary-soft-foreground font-medium hover:underline"
        >
          Explore the dashboard preview
        </Link>
      </p>
    </form>
  );
}
