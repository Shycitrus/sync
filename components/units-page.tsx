"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Graduate, Unit } from "@/lib/types";

const EMPTY = { name: "", phone: "", course: "", className: "", address: "", city: "", state: "", email: "" };

export function UnitsPage() {
  const { ready, state, viewerId, refreshOperation } = useStore();
  const [school, setSchool] = useState("");
  const [ceremonyOn, setCeremonyOn] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");
  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;

  const found = useMemo(() => {
    const units = state?.units ?? [];
    const graduates = state?.graduates ?? [];
    const text = query.trim().toLocaleLowerCase("pt-BR");
    if (!text) return units;
    return units.filter((unit) => {
      if (unit.school.toLocaleLowerCase("pt-BR").includes(text)) return true;
      return graduates.some(
        (graduate) =>
          graduate.institution === unit.school &&
          graduate.ceremonyOn === unit.ceremonyOn &&
          (graduate.name.toLocaleLowerCase("pt-BR").includes(text) || (graduate.contractNumber ?? "").toLocaleLowerCase("pt-BR").includes(text)),
      );
    });
  }, [query, state]);

  if (!ready || !state) return <Pending />;
  if (!viewer || (viewer.role !== "admin" && viewer.role !== "vendedor")) {
    return <PageHeader title="Unidades" description="O cadastro de unidade fica com admin e vendedor." />;
  }

  const units = state.units ?? [];
  const graduates = state.graduates;
  const open = units.find((unit) => unit.id === openId) ?? null;

  async function create() {
    setError("");
    const response = await fetch("/api/units", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ school, ceremonyOn }),
    });
    const body = (await response.json().catch(() => null)) as { unit?: Unit; error?: string } | null;
    if (!response.ok || !body?.unit) {
      setError(body?.error || "Não foi possível cadastrar a unidade.");
      return;
    }
    await refreshOperation();
    setOpenId(body.unit.id);
    setSchool("");
    setCeremonyOn("");
    toast.success("Unidade cadastrada.");
  }

  async function addGraduate(unit: Unit) {
    setError("");
    const response = await fetch("/api/units/graduates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ unitId: unit.id, graduate: draft }),
    });
    const body = (await response.json().catch(() => null)) as { graduate?: Graduate; error?: string } | null;
    if (!response.ok || !body?.graduate) {
      setError(body?.error || "Não foi possível cadastrar o formando.");
      return;
    }
    await refreshOperation();
    setDraft(EMPTY);
    toast.success(`Contrato ${body.graduate.contractNumber}.`);
  }

  async function importFile(unit: Unit, file: File | undefined) {
    if (!file) return;
    setError("");
    const data = new FormData();
    data.set("unitId", unit.id);
    data.set("file", file);
    const response = await fetch("/api/units/import", { method: "POST", body: data });
    const body = (await response.json().catch(() => null)) as { count?: number; error?: string } | null;
    if (!response.ok) {
      setError(body?.error || "A importação não foi gravada.");
      return;
    }
    await refreshOperation();
    toast.success(`${body?.count ?? 0} formandos importados.`);
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Formatura" title="Unidades" description="A unidade é a escola com a data de colação. Cada formando recebe um número de contrato." />
      <form
        className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-[1fr_12rem_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <Field label="Escola/Faculdade">
          <Input value={school} onChange={(event) => setSchool(event.target.value)} className="h-10" />
        </Field>
        <Field label="Colação">
          <Input type="date" value={ceremonyOn} onChange={(event) => setCeremonyOn(event.target.value)} className="h-10" />
        </Field>
        <Button type="submit" className="h-10 self-end px-3">
          Cadastrar unidade
        </Button>
      </form>
      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Escola, nome ou número" className="h-10" />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {found.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma unidade encontrada.</p> : null}
      <ul className="space-y-3">
        {found.map((unit) => {
          const people = graduates.filter((graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn);
          return (
            <li key={unit.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <button type="button" className="w-full text-left" onClick={() => setOpenId(unit.id === openId ? "" : unit.id)}>
                <span className="font-medium">{unit.school}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  Colação {formatDay(unit.ceremonyOn)} · {people.length} formando{people.length === 1 ? "" : "s"}
                </span>
              </button>
              {open?.id === unit.id ? (
                <div className="mt-4 space-y-4">
                  <Link href={`/vender?unidade=${encodeURIComponent(unit.id)}`} className={buttonVariants({ className: "h-10 px-3" })}>
                    Vender unidade
                  </Link>
                  <ul className="space-y-1 text-sm">
                    {people.map((graduate) => (
                      <li key={graduate.id}>
                        {graduate.contractNumber ?? "Sem número"} · {graduate.name}
                        {graduate.className ? ` · ${graduate.className}` : ""}
                      </li>
                    ))}
                  </ul>
                  <form
                    className="grid gap-3 sm:grid-cols-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void addGraduate(unit);
                    }}
                  >
                    <Field label="Nome">
                      <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Telefone">
                      <Input value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Curso">
                      <Input value={draft.course} onChange={(event) => setDraft({ ...draft, course: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Turma">
                      <Input value={draft.className} onChange={(event) => setDraft({ ...draft, className: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Endereço">
                      <Input value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Cidade">
                      <Input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="UF">
                      <Input value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })} className="h-10" />
                    </Field>
                    <div className="flex items-end">
                      <Button type="submit" className="h-10 px-3">
                        Cadastrar formando
                      </Button>
                    </div>
                  </form>
                  <label className="block text-sm">
                    Importar CSV ou XLSX
                    <input
                      type="file"
                      accept=".csv,.xlsx,text/csv"
                      className="mt-1 block w-full text-sm"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void importFile(unit, file);
                      }}
                    />
                  </label>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
