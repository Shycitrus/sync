import "server-only";

import { randomUUID } from "node:crypto";
import { cleanDate } from "@/lib/validate";
import { parseGraduate } from "@/lib/validate";
import { readOperation, writeOperation } from "@/lib/server/operation";
import type { SessionUser } from "@/lib/server/session";
import type { Graduate, GraduateDraft, State, Unit } from "@/lib/types";
import { createSeed } from "@/lib/seed";

export function unitKey(school: string, ceremonyOn: string): string {
  return `u-${school.trim().toLocaleLowerCase("pt-BR")}-${ceremonyOn}`.slice(0, 180);
}

async function loadState(): Promise<State> {
  return (await readOperation()) ?? createSeed("");
}

function canEdit(session: SessionUser): boolean {
  return session.role === "admin" || session.role === "vendedor";
}

export async function createUnit(session: SessionUser, schoolRaw: string, ceremonyRaw: string): Promise<{ ok: true; unit: Unit } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e vendedor cadastram unidade." };
  const school = schoolRaw.trim().replace(/\s+/g, " ");
  const ceremonyOn = cleanDate(ceremonyRaw);
  if (school.length < 3) return { ok: false, message: "Informe a escola ou faculdade." };
  if (!ceremonyOn) return { ok: false, message: "Informe a data de colação." };
  const state = await loadState();
  const id = unitKey(school, ceremonyOn);
  const existing = (state.units ?? []).find((unit) => unit.id === id);
  if (existing) return { ok: true, unit: existing };
  const unit = { id, school, ceremonyOn };
  await writeOperation({ ...state, units: [...(state.units ?? []), unit] }, { ...session, role: "admin" });
  return { ok: true, unit };
}

function nextNumber(state: State): { number: string; saleSeq: number } {
  return { number: `CT-${state.saleSeq}`, saleSeq: state.saleSeq + 1 };
}

export async function addUnitGraduate(
  session: SessionUser,
  unitId: string,
  draft: GraduateDraft,
): Promise<{ ok: true; graduate: Graduate } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e vendedor cadastram formando." };
  const state = await loadState();
  const unit = (state.units ?? []).find((entry) => entry.id === unitId);
  if (!unit) return { ok: false, message: "Unidade não encontrada." };
  const parsed = parseGraduate({ ...draft, institution: unit.school, ceremonyOn: unit.ceremonyOn });
  if (!parsed.ok) return parsed;
  const numbered = nextNumber(state);
  const graduate: Graduate = {
    id: randomUUID(),
    contractNumber: numbered.number,
    ...parsed.value,
    fileName: "",
  };
  await writeOperation(
    { ...state, saleSeq: numbered.saleSeq, graduates: [...state.graduates, graduate], units: state.units ?? [] },
    { ...session, role: "admin" },
  );
  return { ok: true, graduate };
}

export async function importUnitGraduates(
  session: SessionUser,
  unitId: string,
  drafts: { line: string; draft: GraduateDraft }[],
  presetErrors: string[],
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e vendedor importam formandos." };
  const state = await loadState();
  const unit = (state.units ?? []).find((entry) => entry.id === unitId);
  if (!unit) return { ok: false, message: "Unidade não encontrada." };
  const errors = [...presetErrors];
  const ready: GraduateDraft[] = [];
  for (const row of drafts) {
    const parsed = parseGraduate({ ...row.draft, institution: unit.school, ceremonyOn: unit.ceremonyOn });
    if (!parsed.ok) errors.push(`Linha ${row.line}: ${parsed.message}`);
    else ready.push(parsed.value);
  }
  if (errors.length > 0) return { ok: false, message: errors.join(" ") };
  if (ready.length === 0) return { ok: false, message: "A planilha não tem formandos." };
  let saleSeq = state.saleSeq;
  const graduates = [...state.graduates];
  for (const draft of ready) {
    graduates.push({
      id: randomUUID(),
      contractNumber: `CT-${saleSeq}`,
      ...draft,
      fileName: "",
    });
    saleSeq += 1;
  }
  await writeOperation({ ...state, saleSeq, graduates, units: state.units ?? [] }, { ...session, role: "admin" });
  return { ok: true, count: ready.length };
}
