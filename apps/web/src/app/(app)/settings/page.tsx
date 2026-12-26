import { ArrowRight, Palette } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { modulePlaceholders } from "@/config/navigation";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="Settings" description={modulePlaceholders.settings.description} />

      <Link
        href="/settings/appearance"
        className="panel hover:bg-accent focus-visible:outline-ring flex items-center gap-4 p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span className="bg-primary text-primary-foreground grid size-11 shrink-0 place-items-center rounded-lg">
          <Palette className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="type-section block">Appearance</span>
          <span className="text-muted-foreground block text-sm">
            Color mode, accent color and interface preferences
          </span>
        </span>
        <ArrowRight className="text-muted-foreground size-5" />
      </Link>

      <div className="border-input rounded-xl border border-dashed">
        <EmptyState
          icon={modulePlaceholders.settings.icon}
          title="Account and company settings are coming soon"
          description="Editing your profile, company and team arrives in a later phase."
        />
      </div>
    </PageContainer>
  );
}
