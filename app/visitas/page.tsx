import { Suspense } from "react";
import { Pending } from "@/components/bits";
import { VisitsPage } from "@/components/visits-page";

export default function Page() {
  return (
    <Suspense fallback={<Pending label="Abrindo a agenda…" />}>
      <VisitsPage />
    </Suspense>
  );
}
