import type { Metadata } from "next";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { LoginForm } from "@/components/auth/login-form";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(26rem,0.8fr)_1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>

        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <p className="type-overline text-muted-foreground">Company workspace</p>
          <h1 className="type-title mt-3 mb-8">Sign in</h1>
          <LoginForm />
        </main>

        <p className="text-muted-foreground text-xs">Rental · Early foundation preview</p>
      </div>

      <AuthShowcase />
    </div>
  );
}
