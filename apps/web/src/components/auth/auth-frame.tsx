import type { ReactNode } from "react";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

/** The split layout shared by every signed-out and onboarding screen. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(30rem,0.8fr)_1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {children}
        </main>
        <p className="text-muted-foreground text-xs">Rental · Equipment rental management</p>
      </div>
      <AuthShowcase />
    </div>
  );
}

export function AuthHeading({
  overline,
  title,
  description,
}: {
  overline: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-8">
      <p className="type-overline text-muted-foreground">{overline}</p>
      <h1 className="type-title mt-3">{title}</h1>
      {description && <p className="text-muted-foreground mt-2">{description}</p>}
    </div>
  );
}

export const authLinkClass =
  "text-foreground decoration-signal font-bold underline decoration-2 underline-offset-4";
