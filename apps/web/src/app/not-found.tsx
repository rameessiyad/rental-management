import { Compass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 p-6">
      <Logo />
      <p className="text-primary-soft-foreground mt-10 font-mono text-sm font-semibold">404</p>
      <EmptyState
        icon={Compass}
        title="This page doesn’t exist"
        description="The link may be broken, or the page may have moved."
        className="py-4"
        action={
          <Button asChild size="lg">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        }
      />
    </main>
  );
}
