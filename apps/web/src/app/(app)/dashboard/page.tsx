import type { Metadata } from "next";
import { ApiStatus } from "@/components/dashboard/api-status";
import { CategoryUtilization } from "@/components/dashboard/category-utilization";
import { FleetOverview } from "@/components/dashboard/fleet-overview";
import { NewRentalDialog } from "@/components/dashboard/new-rental-dialog";
import { RentalsChart } from "@/components/dashboard/rentals-chart";
import { ReturnsTable } from "@/components/dashboard/returns-table";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import {
  categoryUtilization,
  fleet,
  monthlyRentals,
  pendingReturns,
  upcomingReturns,
} from "@/lib/sample-data/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Today on the yard"
        description="A preview of your rental operation, shown with sample data."
        actions={
          <>
            <ApiStatus />
            <NewRentalDialog />
          </>
        }
      />

      <FleetOverview fleet={fleet} returns={pendingReturns} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ReturnsTable returns={upcomingReturns} />
        <CategoryUtilization categories={categoryUtilization} />
      </div>

      <RentalsChart data={monthlyRentals} />
    </PageContainer>
  );
}
