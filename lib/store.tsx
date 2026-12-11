"use client";

import { useSyncExternalStore } from "react";
import { todayStamp } from "@/lib/dates";
import {
  advanceItem,
  cancelSale,
  cancelVisit,
  placeSale,
  returnItem,
  saveGraduate,
  scheduleVisit,
  updateContract,
  updateMontage as writeMontage,
} from "@/lib/ops";
import { isMagazinePage } from "@/lib/magazine";
import { createSeed } from "@/lib/seed";
import type {
  ContractPatch,
  Focus,
  Graduate,
  GraduateDraft,
  Montage,
  PlaceSaleInput,
  Result,
  Role,
  Seller,
  State,
  Visit,
} from "@/lib/types";

const KEY = "prumo.formaturas.v3";
const PREVIOUS = "prumo.formaturas.v2";
const VIEWER = "prumo.formaturas.viewer";

type Snapshot = {
  ready: boolean;
  state: State | null;
  notice: string | null;
  focus: Focus;
  viewerId: string | null;
};

const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  state: null,
  notice: null,
  focus: null,
  viewerId: null,
};

let current = SERVER_SNAPSHOT;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isRole(value: unknown): value is Role {
  return value === "admin" || value === "vendedor";
}

function isState(value: unknown): value is State {
  if (!value || typeof value !== "object") return false;
  const candidate = value as State;
  if (
    !Array.isArray(candidate.sellers) ||
    !Array.isArray(candidate.graduates) ||
    !Array.isArray(candidate.sales) ||
    !Array.isArray(candidate.visits) ||
    !Array.isArray(candidate.montages) ||
    typeof candidate.seq !== "number" ||
    typeof candidate.saleSeq !== "number"
  ) {
    return false;
  }
  return (
    candidate.sellers.every((person) => Boolean(person) && isRole(person.role) && typeof person.name === "string") &&
    candidate.graduates.every((person) => Boolean(person) && typeof person.fileName === "string") &&
    candidate.visits.every(
      (visit) =>
        Boolean(visit) &&
        typeof visit.id === "string" &&
        typeof visit.sellerId === "string" &&
        typeof visit.graduateId === "string" &&
        typeof visit.on === "string" &&
        typeof visit.note === "string",
    ) &&
    candidate.montages.every((montage) => isMontage(montage)) &&
    candidate.sales.every(
      (sale) =>
        Boolean(sale) &&
        typeof sale.number === "string" &&
        typeof sale.digital === "boolean" &&
        Array.isArray(sale.items) &&
        sale.items.every((item) => Boolean(item) && typeof item.kind === "string"),
    )
  );
}

function isMontage(value: unknown): value is Montage {
  if (!value || typeof value !== "object") return false;
  const item = value as Montage;
  return (
    typeof item.id === "string" &&
    typeof item.saleId === "string" &&
    typeof item.itemId === "string" &&
    Array.isArray(item.photos) &&
    item.photos.every((photo) => Boolean(photo) && typeof photo.id === "string" && typeof photo.name === "string") &&
    Array.isArray(item.excluded) &&
    item.excluded.every((id) => typeof id === "string") &&
    (item.canvasFormat === "30x40" || item.canvasFormat === "40x30") &&
    (item.canvasFit === "recorte" || item.canvasFit === "escala") &&
    typeof item.canvasPhotoId === "string" &&
    typeof item.cropX === "number" &&
    typeof item.cropY === "number" &&
    Array.isArray(item.pages) &&
    item.pages.every((page) => isMagazinePage(page))
  );
}

function withMontages(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as { montages?: unknown };
  if (!Array.isArray(record.montages)) return { ...record, montages: [] };
  return {
    ...record,
    montages: record.montages.map((entry) => {
      if (!entry || typeof entry !== "object") return entry;
      const montage = entry as Montage;
      const pages = Array.isArray(montage.pages) ? montage.pages.filter((page) => isMagazinePage(page)) : [];
      return { ...montage, pages };
    }),
  };
}

function migrate(raw: unknown): State | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as {
    seq: number;
    saleSeq: number;
    sellers: Seller[];
    graduates: Array<Graduate & { nextVisit?: string }>;
    sales: State["sales"];
    visits?: Visit[];
    montages?: Montage[];
  };
  if (
    !Array.isArray(candidate.sellers) ||
    !Array.isArray(candidate.graduates) ||
    !Array.isArray(candidate.sales) ||
    typeof candidate.seq !== "number" ||
    typeof candidate.saleSeq !== "number"
  ) {
    return null;
  }
  const sellers: Seller[] = candidate.sellers.map((person) => ({
    id: person.id,
    name: person.name,
    phone: person.phone,
    role: isRole(person.role) ? person.role : "vendedor",
  }));
  const withAdmins = sellers.some((person) => person.role === "admin")
    ? sellers
    : [
        { id: "a1", name: "Lívia Prado", phone: "(11) 97000-1001", role: "admin" as const },
        { id: "a2", name: "André Vasques", phone: "(11) 97000-1002", role: "admin" as const },
        ...sellers,
      ];
  const graduates = candidate.graduates.map((person) => ({
    id: person.id,
    name: person.name,
    phone: person.phone,
    email: person.email,
    course: person.course,
    institution: person.institution,
    className: person.className,
    ceremonyOn: person.ceremonyOn,
    address: person.address,
    city: person.city,
    state: person.state,
    notes: person.notes,
    fileName: person.fileName,
  }));
  let visits: Visit[] = [];
  if (Array.isArray(candidate.visits)) {
    visits = candidate.visits;
  } else {
    const team = withAdmins.filter((person) => person.role === "vendedor");
    candidate.graduates.forEach((person, index) => {
      if (!person.nextVisit || team.length === 0) return;
      const seller = team[index % team.length];
      if (!seller) return;
      visits.push({
        id: `t-${person.id}`,
        sellerId: seller.id,
        graduateId: person.id,
        on: person.nextVisit,
        note: "",
      });
    });
  }
  const next: State = {
    seq: candidate.seq,
    saleSeq: candidate.saleSeq,
    sellers: withAdmins,
    graduates,
    sales: candidate.sales,
    visits,
    montages: Array.isArray(candidate.montages) ? candidate.montages.filter((montage) => isMontage(montage)) : [],
  };
  return isState(next) ? next : null;
}

function readViewer(state: State): string {
  try {
    const saved = localStorage.getItem(VIEWER);
    if (saved && state.sellers.some((person) => person.id === saved)) return saved;
  } catch {
    return state.sellers.find((person) => person.role === "admin")?.id ?? state.sellers[0]?.id ?? "";
  }
  return state.sellers.find((person) => person.role === "admin")?.id ?? state.sellers[0]?.id ?? "";
}

function load(): Snapshot {
  if (loaded) return current;
  loaded = true;
  let state = createSeed(todayStamp());
  let notice: string | null = null;
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(PREVIOUS);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const prepared = withMontages(parsed);
      const migrated = isState(prepared) ? prepared : migrate(prepared);
      if (migrated) state = migrated;
      else {
        notice =
          "Os dados salvos neste navegador estavam incompletos. Restauramos a operação de exemplo.";
      }
    }
  } catch {
    notice =
      "Não foi possível ler os dados salvos neste navegador. Restauramos a operação de exemplo.";
  }
  current = { ready: true, state, notice, focus: null, viewerId: readViewer(state) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    current = { ...current, notice: "Não há espaço neste navegador para guardar a operação." };
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  return load();
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

function commit(next: Snapshot) {
  current = next;
  if (next.ready && next.state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next.state));
    } catch {
      current = {
        ...next,
        notice: "Não há espaço neste navegador para guardar a operação.",
      };
    }
  }
  emit();
}

function run<T extends object>(
  change: (state: State, today: string) => { state: State; result: Result<T> },
): Result<T> {
  const snapshot = load();
  if (!snapshot.state) {
    return { ok: false, message: "A operação ainda está carregando." };
  }
  const next = change(snapshot.state, todayStamp());
  if (next.result.ok) commit({ ...snapshot, state: next.state });
  return next.result;
}

export function dismissNotice() {
  if (current.notice) commit({ ...current, notice: null });
}

export function useStore() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return {
    ready: snapshot.ready,
    state: snapshot.state,
    notice: snapshot.notice,
    focus: snapshot.focus,
    viewerId: snapshot.viewerId,
    dismissNotice,
    setFocus: (focus: Focus) => commit({ ...load(), focus }),
    reset: () => {
      const state = createSeed(todayStamp());
      commit({
        ready: true,
        state,
        notice: null,
        focus: null,
        viewerId: readViewer(state),
      });
    },
    setViewer: (id: string) => {
      const snapshot = load();
      if (!snapshot.state?.sellers.some((person) => person.id === id)) return;
      try {
        localStorage.setItem(VIEWER, id);
      } catch {
        snapshot.notice = "Não há espaço neste navegador para guardar quem está usando.";
      }
      commit({ ...snapshot, viewerId: id });
    },
    placeSale: (input: PlaceSaleInput) =>
      run((state, today) => placeSale(state, input, today)),
    updateContract: (saleId: string, patch: ContractPatch) =>
      run((state) => updateContract(state, saleId, patch)),
    advanceItem: (saleId: string, itemId: string, tracking?: string) =>
      run((state, today) => advanceItem(state, saleId, itemId, today, tracking)),
    returnItem: (saleId: string, itemId: string, note: string) =>
      run((state, today) => returnItem(state, saleId, itemId, note, today)),
    cancelSale: (saleId: string) => run((state) => cancelSale(state, saleId)),
    saveGraduate: (id: string | null, draft: GraduateDraft, fileName: string | null) =>
      run((state) => saveGraduate(state, { id, draft, fileName })),
    scheduleVisit: (input: { sellerId: string; graduateId: string; on: string; note: string }) =>
      run((state, today) => scheduleVisit(state, { ...input, actorId: load().viewerId ?? "" }, today)),
    cancelVisit: (visitId: string) =>
      run((state) => cancelVisit(state, { actorId: load().viewerId ?? "", visitId })),
    updateMontage: (montage: Montage) =>
      run((state) => writeMontage(state, { actorId: load().viewerId ?? "", montage })),
  };
}
