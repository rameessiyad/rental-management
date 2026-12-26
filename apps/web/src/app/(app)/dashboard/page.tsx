import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { ApiStatus } from "@/components/dashboard/api-status";
import { CategoryUtilization } from "@/components/dashboard/category-utilization";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { RentalsChart } from "@/components/dashboard/rentals-chart";
import { ReturnsTable } from "@/components/dashboard/returns-table";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  categoryUtilization,
  kpis,
  monthlyRentals,
  upcomingReturns,
} from "@/lib/sample-data/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Dashboard"
        description="A preview of your rental operation, shown with sample data."
        actions={
          <>
            <ApiStatus />
            <Button disabled title="Available in a later phase">
              <Plus />
              New rental
            </Button>
          </>
        }
      />

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.label} {...kpi} />
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <RentalsChart data={monthlyRentals} className="xl:col-span-2" />
        <CategoryUtilization categories={categoryUtilization} />
      </div>

      <ReturnsTable returns={upcomingReturns} />
    </PageContainer>
  );
}
