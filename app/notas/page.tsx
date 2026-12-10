import type { Metadata } from "next";
import { InvoicesPage } from "@/components/invoices-page";

export const metadata: Metadata = { title: "Notas fiscais" };

export default function Page() {
  return <InvoicesPage />;
}
