import type { Metadata } from "next";
import { AuthFrame, AuthHeading } from "@/components/auth/auth-frame";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; expired?: string; reset?: string }>;
}) {
  const { next, expired, reset } = await searchParams;
  const notice = reset
    ? "Your password has been changed. Sign in with the new one."
    : expired
      ? "Your session ended. Sign in again to continue."
      : undefined;

  return (
    <AuthFrame>
      <AuthHeading overline="Company workspace" title="Sign in" />
      <LoginForm next={typeof next === "string" ? next : undefined} notice={notice} />
    </AuthFrame>
  );
}
