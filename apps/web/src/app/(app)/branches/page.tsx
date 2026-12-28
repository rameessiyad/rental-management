import { redirect } from "next/navigation";

/** Branches moved under Settings; old links keep working. */
export default function BranchesPage() {
  redirect("/settings/branches");
}
