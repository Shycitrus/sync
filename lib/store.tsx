"use client";

import { useSyncExternalStore } from "react";
import { todayStamp } from "@/lib/dates";
import {
  advanceItem,
  cancelSale,
  placeSale,
  returnItem,
  saveGraduate,
  updateContract,
} from "@/lib/ops";
import { createSeed } from "@/lib/seed";
import type {
  ContractPatch,
  Focus,
  GraduateDraft,
  PlaceSaleInput,
  Result,
  State,
} from "@/lib/types";

const KEY = "prumo.formaturas.v2";

type Snapshot = {
  ready: boolean;
  state: State | null;
  notice: string | null;
  focus: Focus;
};

const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  state: null,
  notice: null,
  focus: null,
};

let current = SERVER_SNAPSHOT;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isState(value: unknown): value is State {
  if (!value || typeof value !== "object") return false;
  const candidate = value as State;
  if (
    !Array.isArray(candidate.sellers) ||
    !Array.isArray(candidate.graduates) ||
    !Array.isArray(candidate.sales) ||
    typeof candidate.seq !== "number" ||
    typeof candidate.saleSeq !== "number"
  ) {
    return false;
  }
  return (
    candidate.graduates.every((person) => Boolean(person) && typeof person.fileName === "string") &&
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

function load(): Snapshot {
  if (loaded) return current;
  loaded = true;
  let state = createSeed(todayStamp());
  let notice: string | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isState(parsed)) state = parsed;
      else {
        notice =
          "Os dados salvos neste navegador estavam incompletos. Restauramos a operação de exemplo.";
      }
    }
  } catch {
    notice =
      "Não foi possível ler os dados salvos neste navegador. Restauramos a operação de exemplo.";
  }
  current = { ready: true, state, notice, focus: null };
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
    dismissNotice,
    setFocus: (focus: Focus) => commit({ ...load(), focus }),
    reset: () => {
      commit({
        ready: true,
        state: createSeed(todayStamp()),
        notice: null,
        focus: null,
      });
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
  };
}
