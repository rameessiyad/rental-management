import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SessionProvider } from "@/components/auth/session-provider";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { SignOutLink } from "@/components/onboarding/sign-out-link";

export const metadata: Metadata = { title: "Set up your company" };

export default function WorkspaceOnboardingPage() {
  return (
    <SessionProvider>
      <AuthFrame wide>
        <OnboardingWizard mode="workspace" />
        <SignOutLink />
      </AuthFrame>
    </SessionProvider>
  );
}
