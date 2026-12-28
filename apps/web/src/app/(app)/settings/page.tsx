import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { modulePlaceholders, settingsChildren } from "@/config/navigation";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="Settings" description={modulePlaceholders.settings.description} />

      <div className="grid gap-4 md:grid-cols-2">
        {settingsChildren.map(({ href, label, description, icon: Icon }) => (
          <Link
            key={href}
            href={href as Route}
            className="panel hover:bg-accent focus-visible:outline-ring flex items-center gap-4 p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span className="bg-primary text-primary-foreground grid size-11 shrink-0 place-items-center rounded-lg">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="type-section block">{label}</span>
              <span className="text-muted-foreground block text-sm">{description}</span>
            </span>
            <ArrowRight className="text-muted-foreground size-5" />
          </Link>
        ))}
      </div>
    </PageContainer>
  );
}
