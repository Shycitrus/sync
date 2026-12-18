"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useStore } from "@/lib/store";

export function ClausesPage() {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (viewer?.role !== "admin") {
    return <p className="text-sm text-muted-foreground">As cláusulas padrão ficam com o admin.</p>;
  }
  return <ClausesEditor initial={state.clauses} />;
}

function ClausesEditor({ initial }: { initial: string[] }) {
  const { setClauses } = useStore();
  const [rows, setRows] = useState(initial);
  const [error, setError] = useState("");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin"
        title="Cláusulas padrão"
        description="Este texto entra em todo contrato de venda, na parte de condições. A combinação extra de cada visita continua no próprio contrato."
      />
      <form
        className="grid max-w-2xl gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const result = setClauses(rows);
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setError("");
          setRows(result.ok ? rows.map((item) => item.trim()).filter(Boolean) : rows);
          toast.success(result.message);
        }}
      >
        {rows.map((row, index) => (
          <Field key={index} label={`Cláusula ${index + 1}`}>
            <Textarea
              value={row}
              onChange={(event) =>
                setRows((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
              }
            />
            <Button
              type="button"
              variant="outline"
              className="mt-2 h-9 px-3"
              onClick={() => setRows((current) => current.filter((_, itemIndex) => itemIndex !== index))}
            >
              Tirar
            </Button>
          </Field>
        ))}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-3"
            onClick={() => setRows((current) => (current.length >= 20 ? current : [...current, ""]))}
          >
            Adicionar cláusula
          </Button>
          <Button type="submit" className="h-10 px-3">
            Salvar cláusulas
          </Button>
        </div>
      </form>
    </div>
  );
}
