"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { personalInfoSchema, type PersonalInfoInput } from "@rental/shared";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { authLinkClass } from "@/components/auth/auth-frame";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { FormSection, StepActions } from "@/components/onboarding/form-layout";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";

interface PersonalStepProps {
  defaultValues: PersonalInfoInput;
  emailError?: string;
  onNext: (values: PersonalInfoInput) => void;
}

export function PersonalStep({ defaultValues, emailError, onNext }: PersonalStepProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PersonalInfoInput>({
    resolver: zodResolver(personalInfoSchema),
    defaultValues,
    errors: emailError ? { email: { type: "server", message: emailError } } : undefined,
  });
  const password = useWatch({ control, name: "password" });

  // Tell the user about a taken address now, not after three more steps.
  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api<{ available: boolean }>("POST", "/auth/check-email", {
      email: values.email,
    });
    if (!result.success) setFailure(result.error.message);
    else if (!result.data.available) {
      setError("email", { message: "An account with this email already exists" });
    } else onNext(values);
  });

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-7">
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      <FormSection title="Your details">
        <FormField id="fullName" label="Full name" error={errors.fullName?.message}>
          <Input
            autoComplete="name"
            placeholder="Your name"
            {...fieldA11yProps("fullName", errors.fullName?.message)}
            {...register("fullName")}
          />
        </FormField>
        <FormField id="email" label="Work email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            {...fieldA11yProps("email", errors.email?.message)}
            {...register("email")}
          />
        </FormField>
      </FormSection>
      <FormSection title="Password">
        <FormField id="password" label="Password" error={errors.password?.message}>
          <PasswordInput
            autoComplete="new-password"
            {...fieldA11yProps("password", errors.password?.message)}
            {...register("password")}
          />
        </FormField>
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
        <div className="@lg:col-span-2">
          <PasswordChecklist value={password} />
        </div>
      </FormSection>
      <StepActions>
        <p className="text-muted-foreground text-center text-sm">
          Already have an account?{" "}
          <Link href="/login" className={authLinkClass}>
            Sign in
          </Link>
        </p>
        <SubmitButton pending={isSubmitting}>Continue</SubmitButton>
      </StepActions>
    </form>
  );
}
