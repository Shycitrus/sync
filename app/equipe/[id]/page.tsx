"use client";

import { useParams } from "next/navigation";
import { TeamProfile } from "@/components/team-page";

export default function Page() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  return <TeamProfile sellerId={id} />;
}