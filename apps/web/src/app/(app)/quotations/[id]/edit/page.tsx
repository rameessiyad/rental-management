import type { Metadata } from "next";
import { QuotationEditor } from "@/components/documents/quotation-editor";

export const metadata: Metadata = { title: "Edit quotation" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuotationEditor id={encodeURIComponent(id)} />;
}
