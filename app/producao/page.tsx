import { Suspense } from "react";
import { Pending } from "@/components/bits";
import { ProductionPage } from "@/components/production-page";

export default function Page() {
  return (
    <Suspense fallback={<Pending label="Abrindo a fila…" />}>
      <ProductionPage />
    </Suspense>
  );
}
