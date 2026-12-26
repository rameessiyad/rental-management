import type { Metadata } from "next";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { LoginForm } from "@/components/auth/login-form";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <AuthShowcase />

      <main className="bg-card relative flex flex-col items-center justify-center px-6 py-16">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <div className="mb-8 space-y-1">
            <h1 className="type-title">Welcome back</h1>
            <p className="text-muted-foreground text-sm">Sign in to your company workspace.</p>
          </div>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
