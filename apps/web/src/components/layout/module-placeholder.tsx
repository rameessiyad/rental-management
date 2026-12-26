import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { modulePlaceholders, type ModuleSlug } from "@/config/navigation";

/** Stand-in page for a module that has not been built yet. */
export function ModulePlaceholder({ slug }: { slug: ModuleSlug }) {
  const { label, description, icon } = modulePlaceholders[slug];

  return (
    <PageContainer>
      <PageHeader title={label} description={description} />
      <div className="border-input rounded-xl border border-dashed">
        <EmptyState
          icon={icon}
          title={`${label} is coming soon`}
          description="This module is planned for a later phase. The foundation is ready for it."
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard">Back to dashboard</Link>
            </Button>
          }
        />
      </div>
    </PageContainer>
  );
}
