"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Choice } from "@/components/choice";
import { Field, PageHeader, Pending } from "@/components/bits";
import { VisitList } from "@/components/visit-list";
import { Button, buttonVariants } from "@/components/ui/button";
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
  if (viewer?.role !== "admin") {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Agenda"
          title="Visitas"
          description="Quem marca e vê todas as visitas é o admin. O vendedor vê as dele no próprio perfil."
        />
        {viewer?.role === "vendedor" ? (
          <Link href={`/vendedores/${viewer.id}`} className={buttonVariants({ className: "h-10 px-3" })}>
            Abrir meu perfil
          </Link>
        ) : null}
      </div>
    );
  }
  const today = todayStamp();
  const upcoming = state.visits.filter((visit) => visit.on >= today);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin"
        title="Visitas"
        description="Marque quem vai na casa do formando. A visita aparece no perfil desse vendedor, e aqui fica a agenda inteira."
      />
      <ScheduleForm key={preset || "nova"} preset={preset} />
      <section className="space-y-3">
        <h2 className="text-sm font-medium">O que está marcado</h2>
        <VisitList
          visits={upcoming}
          showSeller
          canSell={false}
          canCancel
          empty="Nenhuma visita marcada. Escolha o vendedor, o formando e o dia."
        />
      </section>
    </div>
  );
}

function ScheduleForm({ preset }: { preset: string }) {
  const { state, scheduleVisit } = useStore();
  const sellers = state?.sellers.filter((person) => person.role === "vendedor") ?? [];
  const graduates = state?.graduates ?? [];
  const presetOk = sellers.some((seller) => seller.id === preset);
  const [sellerId, setSellerId] = useState(presetOk ? preset : sellers[0]?.id ?? "");
  const [graduateId, setGraduateId] = useState(graduates[0]?.id ?? "");
  const [on, setOn] = useState(todayStamp());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  return (
    <form
      className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const result = scheduleVisit({ sellerId, graduateId, on, note });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setError("");
        setNote("");
        toast.success(result.message);
      }}
    >
      <Field label="Vendedor">
        <Choice
          value={sellerId}
          onValueChange={setSellerId}
          options={sellers.map((seller) => ({ value: seller.id, label: seller.name }))}
        />
      </Field>
      <Field label="Formando">
        <Choice
          value={graduateId}
          onValueChange={setGraduateId}
          options={graduates.map((person) => ({
            value: person.id,
            label: `${person.name} · ${person.institution}`,
          }))}
        />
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
