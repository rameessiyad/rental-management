"use client";

import type { CompanyInput, PersonalInfoInput, SessionContext } from "@rental/shared";
import { Check, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { AuthHeading } from "@/components/auth/auth-frame";
import { BusinessStep } from "@/components/onboarding/business-step";
import { CompanyStep } from "@/components/onboarding/company-step";
import { PersonalStep } from "@/components/onboarding/personal-step";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

type Step = "personal" | "company" | "business" | "creating" | "done";

const headings: Record<"personal" | "company" | "business", [string, string]> = {
  personal: ["Create your account", "You’ll be the owner of your company workspace."],
  company: ["About your company", "This sets up your workspace and first branch."],
  business: [
    "What do you rent out?",
    "Pick all that apply. It tailors future defaults and never limits what you can do.",
  ],
};

/**
 * "register" creates the account and company together; "workspace" creates a company for
 * someone already signed in. Nothing is saved until the last step, in one transaction.
 */
export function OnboardingWizard({ mode }: { mode: "register" | "workspace" }) {
  const [step, setStep] = useState<Step>(mode === "register" ? "personal" : "company");
  const [personal, setPersonal] = useState<PersonalInfoInput>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [company, setCompany] = useState<CompanyInput>({
    name: "",
    country: "",
    currency: "",
    contactPhone: "",
  });
  const [businessTypes, setBusinessTypes] = useState<string[]>([]);
  const [emailError, setEmailError] = useState<string>();
  const [failure, setFailure] = useState<string | null>(null);

  const order: Step[] =
    mode === "register" ? ["personal", "company", "business"] : ["company", "business"];
  const labels = { personal: "You", company: "Company", business: "Business" } as const;

  async function create() {
    setStep("creating");
    setFailure(null);
    const workspace = { ...company, businessTypes };
    const result =
      mode === "register"
        ? await api<SessionContext>("POST", "/auth/register", { ...personal, workspace })
        : await api<SessionContext>("POST", "/tenants", workspace);

    if (result.success) {
      setStep("done");
      return;
    }
    if (result.status === 409) {
      setEmailError(result.error.message);
      setStep("personal");
      return;
    }
    const detail = result.error.details?.[0];
    setFailure(detail ? detail.message : result.error.message);
    setStep("business");
  }

  if (step === "creating") {
    return (
      <div role="status" className="mx-auto w-full max-w-md text-center">
        <LoaderCircle aria-hidden className="text-muted-foreground mx-auto size-10 animate-spin" />
        <h1 className="type-title mt-6">Creating your workspace</h1>
        <p className="text-muted-foreground mt-2">
          Setting up {company.name}, its first branch and your owner access.
        </p>
      </div>
    );
  }

  if (step === "done") {
    return (
      <div role="status" className="mx-auto w-full max-w-md">
        <span className="bg-primary text-primary-foreground mb-6 grid size-14 place-items-center rounded-xl">
          <Check aria-hidden className="size-8" />
        </span>
        <AuthHeading
          overline="All set"
          title={`Welcome to ${company.name}`}
          description="Your workspace is ready."
        />
        <ul className="panel mb-6 space-y-3 p-5 text-sm">
          {["Company workspace created", "Main branch added", "You are the owner"].map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check aria-hidden className="text-success size-4" />
              {item}
            </li>
          ))}
        </ul>
        <Button size="lg" className="w-full" onClick={() => window.location.assign("/dashboard")}>
          Go to dashboard
        </Button>
      </div>
    );
  }

  const [title, description] = headings[step];
  const index = order.indexOf(step);

  return (
    // Steps lay out by the form's own width; all their controls share one height.
    <div className="@container [&_input:not([type=checkbox])]:h-11 [&_select]:h-11">
      <StepIndicator
        steps={order.map((item) => labels[item as keyof typeof labels])}
        current={index}
      />
      <AuthHeading
        overline={`Step ${index + 1} of ${order.length}`}
        title={title}
        description={description}
      />
      {step === "personal" && (
        <PersonalStep
          defaultValues={personal}
          emailError={emailError}
          onNext={(values) => {
            setPersonal(values);
            setEmailError(undefined);
            setStep("company");
          }}
        />
      )}
      {step === "company" && (
        <CompanyStep
          defaultValues={company}
          onBack={
            mode === "register"
              ? (values) => {
                  setCompany(values);
                  setStep("personal");
                }
              : undefined
          }
          onNext={(values) => {
            setCompany(values);
            setStep("business");
          }}
        />
      )}
      {step === "business" && (
        <BusinessStep
          selected={businessTypes}
          onChange={setBusinessTypes}
          onBack={() => setStep("company")}
          onSubmit={() => void create()}
          failure={failure}
        />
      )}
    </div>
  );
}
