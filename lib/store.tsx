"use client";

import { useSyncExternalStore } from "react";
import { todayStamp } from "@/lib/dates";
import {
  adjustStock,
  advanceOrder,
  cancelOrder,
  createCustomer,
  createPayable,
  createProduct,
  emitInvoice,
  placeOrder,
  settlePayable,
  settleReceivable,
  updateProduct,
} from "@/lib/ops";
import { createSeed } from "@/lib/seed";
import type {
  Focus,
  NewCustomerInput,
  NewOrderInput,
  NewPayableInput,
  NewProductInput,
  Preset,
  Result,
  State,
} from "@/lib/types";

const KEY = "prumo.casa-lumina.v1";

type Snapshot = {
  ready: boolean;
  state: State | null;
  notice: string | null;
  focus: Focus | null;
  preset: Preset | null;
};

const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  state: null,
  notice: null,
  focus: null,
  preset: null,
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
    !Array.isArray(candidate.products) ||
    !Array.isArray(candidate.customers) ||
    !Array.isArray(candidate.orders) ||
    !Array.isArray(candidate.receivables) ||
    !Array.isArray(candidate.payables)
  ) {
    return false;
  }
  return candidate.orders.every(
    (order) =>
      Boolean(order) &&
      Array.isArray(order.items) &&
      Boolean(order.invoice) &&
      typeof order.number === "string",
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
          "Os dados salvos neste navegador estavam incompletos. Restauramos a loja de exemplo.";
      }
    }
  } catch {
    notice =
      "Não foi possível ler os dados salvos neste navegador. Restauramos a loja de exemplo.";
  }
  current = { ...current, ready: true, state, notice };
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
  const today = todayStamp();
  const next = change(snapshot.state, today);
  if (next.result.ok) commit({ ...snapshot, state: next.state });
  return next.result;
}

export function useStore() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return {
    ready: snapshot.ready,
    state: snapshot.state,
    notice: snapshot.notice,
    focus: snapshot.focus,
    preset: snapshot.preset,
    dismissNotice: () => {
      if (current.notice) commit({ ...current, notice: null });
    },
    setFocus: (focus: Focus | null) => commit({ ...load(), focus }),
    setPreset: (preset: Preset | null) => commit({ ...load(), preset }),
    reset: () => {
      commit({
        ready: true,
        state: createSeed(todayStamp()),
        notice: null,
        focus: null,
        preset: null,
      });
    },
    placeOrder: (input: NewOrderInput) =>
      run((state, today) => placeOrder(state, input, today)),
    advanceOrder: (orderId: string, tracking?: string) =>
      run((state) => advanceOrder(state, orderId, tracking)),
    cancelOrder: (orderId: string) =>
      run((state, today) => cancelOrder(state, orderId, today)),
    emitInvoice: (orderId: string) =>
      run((state, today) => emitInvoice(state, orderId, today)),
    adjustStock: (productId: string, delta: number) =>
      run((state) => adjustStock(state, productId, delta)),
    updateProduct: (
      productId: string,
      patch: { price: number; cost: number; minStock: number },
    ) => run((state) => updateProduct(state, productId, patch)),
    createProduct: (input: NewProductInput) =>
      run((state) => createProduct(state, input)),
    createCustomer: (input: NewCustomerInput) =>
      run((state) => createCustomer(state, input)),
    createPayable: (input: NewPayableInput) =>
      run((state) => createPayable(state, input)),
    settleReceivable: (id: string) =>
      run((state, today) => settleReceivable(state, id, today)),
    settlePayable: (id: string) =>
      run((state, today) => settlePayable(state, id, today)),
  };
}
