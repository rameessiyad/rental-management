import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth/auth-frame";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Create your workspace" };

export default function RegisterPage() {
  return (
    <AuthFrame wide>
      <OnboardingWizard mode="register" />
    </AuthFrame>
  );
}
