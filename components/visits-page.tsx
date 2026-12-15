"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Choice } from "@/components/choice";
import { Field, PageHeader, Pending } from "@/components/bits";
import { VisitList } from "@/components/visit-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { todayStamp } from "@/lib/dates";
import { useStore } from "@/lib/store";

export function VisitsPage() {
  const params = useSearchParams();
  const preset = params.get("vendedor") ?? "";
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (viewer?.role !== "admin" && viewer?.role !== "vendedor") {
    return <p className="text-sm text-muted-foreground">As visitas ficam com o vendedor e com o admin.</p>;
  }
  const today = todayStamp();
  const own = viewer.role === "vendedor";
  const upcoming = state.visits.filter((visit) => visit.on >= today && (!own || visit.sellerId === viewer.id));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={own ? "Minha agenda" : "Admin"}
        title="Visitas"
        description={
          own
            ? "As visitas deste login ficam só aqui. Outro vendedor não vê esta agenda."
            : "A agenda inteira fica com o admin. Cada vendedor vê apenas as visitas do próprio login."
        }
      />
      <ScheduleForm key={`${viewer.id}:${preset || "nova"}`} preset={own ? viewer.id : preset} lockedSeller={own} />
      <section className="space-y-3">
        <h2 className="text-sm font-medium">O que está marcado</h2>
        <VisitList
          visits={upcoming}
          showSeller={!own}
          canSell={own}
          canCancel
          empty={own ? "Nenhuma visita marcada no seu login." : "Nenhuma visita marcada. Digite o nome do formando e o dia."}
        />
      </section>
    </div>
  );
}

function ScheduleForm({ preset, lockedSeller }: { preset: string; lockedSeller: boolean }) {
  const { state, scheduleVisit } = useStore();
  const sellers = state?.sellers.filter((person) => person.role === "vendedor") ?? [];
  const presetOk = sellers.some((seller) => seller.id === preset);
  const [sellerId, setSellerId] = useState(presetOk ? preset : sellers[0]?.id ?? "");
  const [name, setName] = useState("");
  const [on, setOn] = useState(todayStamp());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  return (
    <form
      className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const result = scheduleVisit({ sellerId, name, on, note });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setError("");
        setName("");
        setNote("");
        toast.success(result.message);
      }}
    >
      {!lockedSeller && sellers.length === 0 ? (
        <p className="text-sm text-muted-foreground sm:col-span-2">Sem vendedor cadastrado, a visita fica no seu login de admin.</p>
      ) : null}
      {lockedSeller || sellers.length === 0 ? null : (
        <Field label="Vendedor">
          <Choice
            value={sellerId}
            onValueChange={setSellerId}
            options={sellers.map((seller) => ({ value: seller.id, label: seller.name }))}
          />
        </Field>
      )}
      <Field label="Nome do formando">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome de quem vai receber a visita" className="h-10" />
      </Field>
      <Field label="Dia">
        <Input type="date" value={on} onChange={(event) => setOn(event.target.value)} className="h-10" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Observação" hint="Opcional. Horário, o que levar, quem acompanha.">
          <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" className="h-10 px-3">
          Agendar visita
        </Button>
      </div>
    </form>
  );
}
