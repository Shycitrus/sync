import { Suspense } from "react";
import { Pending } from "@/components/bits";
import { UnitSaleForm } from "@/components/unit-sale-form";

export default function Page() {
  return (
    <Suspense fallback={<Pending label="Abrindo a venda…" />}>
      <UnitSaleForm />
    </Suspense>
  );
}
