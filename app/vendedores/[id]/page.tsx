"use client";

import { useParams } from "next/navigation";
import { SellerProfile } from "@/components/sellers-page";

export default function Page() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  return <SellerProfile sellerId={id} />;
}
