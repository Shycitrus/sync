"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/bits";
import type { Graduate, GraduateDraft } from "@/lib/types";

export function emptyGraduate(): GraduateDraft {
  return {
    name: "",
    phone: "",
    email: "",
    course: "",
    institution: "",
    className: "",
    ceremonyOn: "",
    address: "",
    city: "São Paulo",
    state: "SP",
    notes: "",
    nextVisit: "",
  };
}

export function graduateToDraft(graduate: Graduate): GraduateDraft {
  return {
    name: graduate.name,
    phone: graduate.phone,
    email: graduate.email,
    course: graduate.course,
    institution: graduate.institution,
    className: graduate.className,
    ceremonyOn: graduate.ceremonyOn,
    address: graduate.address,
    city: graduate.city,
    state: graduate.state,
    notes: graduate.notes,
    nextVisit: graduate.nextVisit,
  };
}

export function GraduateFields({
  value,
  onChange,
}: {
  value: GraduateDraft;
  onChange: (next: GraduateDraft) => void;
}) {
  function set<K extends keyof GraduateDraft>(key: K, next: GraduateDraft[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome">
        <Input value={value.name} onChange={(event) => set("name", event.target.value)} className="h-10" />
      </Field>
      <Field label="Telefone">
        <Input value={value.phone} onChange={(event) => set("phone", event.target.value)} className="h-10" inputMode="tel" />
      </Field>
      <Field label="Curso">
        <Input value={value.course} onChange={(event) => set("course", event.target.value)} className="h-10" placeholder="Medicina" />
      </Field>
      <Field label="Instituição">
        <Input value={value.institution} onChange={(event) => set("institution", event.target.value)} className="h-10" placeholder="UNIFESP" />
      </Field>
      <Field label="Turma">
        <Input value={value.className} onChange={(event) => set("className", event.target.value)} className="h-10" placeholder="Turma 86" />
      </Field>
      <Field label="Colação">
        <Input type="date" value={value.ceremonyOn} onChange={(event) => set("ceremonyOn", event.target.value)} className="h-10" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Endereço da visita">
          <Input value={value.address} onChange={(event) => set("address", event.target.value)} className="h-10" placeholder="Rua, número, bairro" />
        </Field>
      </div>
      <Field label="Cidade">
        <Input value={value.city} onChange={(event) => set("city", event.target.value)} className="h-10" />
      </Field>
      <Field label="UF">
        <Input value={value.state} onChange={(event) => set("state", event.target.value)} className="h-10" maxLength={2} />
      </Field>
      <Field label="E-mail" hint="Opcional">
        <Input type="email" value={value.email} onChange={(event) => set("email", event.target.value)} className="h-10" />
      </Field>
      <Field label="Próxima visita" hint="Se a venda não fechar hoje">
        <Input type="date" value={value.nextVisit} onChange={(event) => set("nextVisit", event.target.value)} className="h-10" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Observação da casa">
          <Textarea value={value.notes} onChange={(event) => set("notes", event.target.value)} />
        </Field>
      </div>
    </div>
  );
}
