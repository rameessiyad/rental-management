import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="p-6">
        <Logo />
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 pb-16">
        <p className="type-figure text-[clamp(7rem,28vw,16rem)]">404</p>
        <div aria-hidden className="stripes my-6 h-4" />
        <h1 className="type-title">This page doesn’t exist</h1>
        <p className="text-muted-foreground mt-3">
          The link may be broken, or the page may have moved.
        </p>
        <Button asChild size="lg" className="mt-8 self-start">
          <Link href="/dashboard">
            <ArrowLeft />
            Go to dashboard
          </Link>
        </Button>
      </div>
    </main>
  );
}
