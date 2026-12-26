import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Branches" };

export default function BranchesPage() {
  return <ModulePlaceholder slug="branches" />;
}
