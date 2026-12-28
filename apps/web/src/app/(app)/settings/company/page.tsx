import type { Metadata } from "next";
import { CompanyProfile } from "@/components/company/company-profile";

export const metadata: Metadata = { title: "Company profile" };

export default function CompanyProfilePage() {
  return <CompanyProfile />;
}
