import { Suspense } from "react";
import { Pending } from "@/components/bits";
import { SaleForm } from "@/components/sale-form";

export default function Page() {
  return (
    <Suspense fallback={<Pending label="Abrindo a visita…" />}>
      <SaleForm />
    </Suspense>
  );
}
