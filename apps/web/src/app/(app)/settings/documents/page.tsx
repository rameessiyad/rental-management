import type { Metadata } from "next";
import { DocumentSettingsView } from "@/components/documents/document-settings-form";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return <DocumentSettingsView />;
}
