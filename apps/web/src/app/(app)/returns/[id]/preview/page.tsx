import type { Metadata } from "next";
import { DocumentPreview } from "@/components/documents/document-preview";

export const metadata: Metadata = { title: "Return note" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentPreview kind="return" id={encodeURIComponent(id)} />;
}
