"use client";

import { useParams } from "next/navigation";
import { MontageEditor } from "@/components/montage-editor";

export default function Page() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  return <MontageEditor itemId={id} />;
}
