"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { emailOnlySchema, type EmailOnlyInput } from "@rental/shared";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthHeading, authLinkClass } from "@/components/auth/auth-frame";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmailOnlyInput>({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: "" },
  });

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api("POST", "/auth/forgot-password", values);
    if (result.success) setSentTo(values.email);
    else setFailure(result.error.message);
  });

  if (sentTo) {
    return (
      <div role="status">
        <span className="bg-primary text-primary-foreground mb-6 grid size-14 place-items-center rounded-xl">
          <MailCheck aria-hidden className="size-7" />
        </span>
        <AuthHeading
          overline="Password help"
          title="Check your email"
          description={`If an account exists for ${sentTo}, a reset link is on its way. It expires in 30 minutes.`}
        />
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <AuthHeading
        overline="Password help"
        title="Forgot your password?"
        description="Enter your work email and we’ll send you a link to choose a new one."
      />
      <form noValidate method="post" onSubmit={submit} className="space-y-5">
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
        <SubmitButton pending={isSubmitting} className="w-full">
          Send reset link
        </SubmitButton>
        <p className="text-muted-foreground text-center text-sm">
          Remembered it?{" "}
          <Link href="/login" className={authLinkClass}>
            Back to sign in
          </Link>
        </p>
      </form>
    </>
  );
}
