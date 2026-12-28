import type { Metadata } from "next";
import { BranchesView } from "@/components/branches/branches-view";

export const metadata: Metadata = { title: "Branches" };

export default function BranchSettingsPage() {
  return <BranchesView />;
}
