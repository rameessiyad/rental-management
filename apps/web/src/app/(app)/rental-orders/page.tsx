import type { Metadata } from "next";
import { DocumentList } from "@/components/documents/document-list";

export const metadata: Metadata = { title: "Rental orders" };

export default function Page() {
  return <DocumentList kind="order" />;
}
