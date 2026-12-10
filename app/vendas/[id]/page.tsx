"use client";

import { useParams } from "next/navigation";
import { ContractPage } from "@/components/contract-page";

export default function Page() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  return <ContractPage saleId={id} />;
}
