import type { ReactNode } from "react";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";

/**
 * The split layout shared by every signed-out and onboarding screen. `wide` gives
 * multi-column forms the larger share and narrows the showcase.
 */
export function AuthFrame({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div
      className={cn(
        "grid min-h-dvh",
        wide
          ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
          : "lg:grid-cols-[minmax(30rem,0.8fr)_1fr]",
      )}
    >
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <main
          className={cn(
            "mx-auto flex w-full flex-1 flex-col justify-center py-10",
            wide ? "max-w-2xl 2xl:max-w-3xl" : "max-w-md",
          )}
        >
          {children}
        </main>
        <p className="text-muted-foreground text-xs">Rental · Equipment rental management</p>
      </div>
      <AuthShowcase compact={wide} />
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
