import type { Metadata } from "next";
import { QuotationEditor } from "@/components/documents/quotation-editor";

export const metadata: Metadata = { title: "New quotation" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string }>;
}) {
  const { bookingId } = await searchParams;
  return <QuotationEditor bookingId={bookingId && encodeURIComponent(bookingId)} />;
}
