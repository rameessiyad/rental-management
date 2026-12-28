import type { Metadata } from "next";
import { DocumentProfile } from "@/components/documents/document-detail";

export const metadata: Metadata = { title: "Quotation" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentProfile kind="quotation" id={encodeURIComponent(id)} />;
}
