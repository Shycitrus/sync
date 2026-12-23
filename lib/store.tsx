"use client";

import { useEffect, useSyncExternalStore } from "react";
import { todayStamp } from "@/lib/dates";
import { normalizeEmail, sampleAccounts, sampleSellers } from "@/lib/accounts";
import { isMagazinePage } from "@/lib/magazine";
import { normalizeBook, normalizeClauses } from "@/lib/prices";
import {
  advanceItem,
  cancelSale,
  cancelVisit,
  createProductionGroup,
  placeUnitSale,
  registerAccount,
  returnItem,
  saveGraduate,
  scheduleVisit,
  setAccountRole,
  setClauses,
  setPrices,
  setProductionTags,
  updateContract,
  updateMontage as writeMontage,
  updateProfile,
} from "@/lib/ops";
import { createSeed } from "@/lib/seed";
import type {
  Account,
  ContractPatch,
  Focus,
  Graduate,
  GraduateDraft,
  Montage,
  MontageTemplate,
  UnitSaleInput,
  ProductionGroup,
  PriceBook,
  Result,
  Role,
  Seller,
  State,
  Visit,
} from "@/lib/types";

const KEY = "prumo.formaturas.v4";

type SessionUser = { sellerId: string; role: Role; email: string; name: string; phone: string };

type Snapshot = {
  ready: boolean;
  state: State | null;
  notice: string | null;
  focus: Focus;
  viewerId: string | null;
  sessionKnown: boolean;
};

const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  state: null,
  notice: null,
  focus: null,
  viewerId: null,
  sessionKnown: false,
};

let current = SERVER_SNAPSHOT;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isRole(value: unknown): value is Role {
  return value === "admin" || value === "vendedor" || value === "operador";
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
    !Array.isArray(candidate.accounts) ||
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
    candidate.accounts.every((account) => isAccount(account)) &&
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
    item.pages.every((page) => isMagazinePage(page)) &&
    typeof item.useTemplates === "boolean" &&
    (item.albumFormat === "305x235" || item.albumFormat === "355x265") &&
    Array.isArray(item.templates) &&
    item.templates.every((template) => isTemplate(template))
  );
}

function isTemplate(value: unknown): value is MontageTemplate {
  if (!value || typeof value !== "object") return false;
  const template = value as MontageTemplate;
  return (
    typeof template.id === "string" &&
    typeof template.name === "string" &&
    typeof template.under === "boolean" &&
    Array.isArray(template.slots) &&
    template.slots.every(
      (slot) =>
        Boolean(slot) &&
        typeof slot.x === "number" &&
        typeof slot.y === "number" &&
        typeof slot.w === "number" &&
        typeof slot.h === "number",
    )
  );
}

function isAccount(value: unknown): value is Account {
  if (!value || typeof value !== "object") return false;
  const account = value as Account;
  return (
    typeof account.id === "string" &&
    typeof account.sellerId === "string" &&
    typeof account.email === "string"
  );
}

function stripAccount(account: Account): Account {
  return { id: account.id, sellerId: account.sellerId, email: normalizeEmail(account.email) };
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
      const templates = Array.isArray(montage.templates) ? montage.templates.filter((template) => isTemplate(template)) : [];
      return {
        ...montage,
        pages,
        templates,
        useTemplates: montage.useTemplates === true,
        albumFormat: montage.albumFormat === "355x265" ? "355x265" : "305x235",
        albumFit: montage.albumFit === "recortar" ? "recortar" : "achatar",
        published: montage.published === true,
        tags: Array.isArray(montage.tags)
          ? montage.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0).slice(0, 8)
          : [],
      };
    }),
  };
}

function withVisits(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as { visits?: unknown };
  if (!Array.isArray(record.visits)) return value;
  return {
    ...record,
    visits: record.visits.map((entry) => {
      if (!entry || typeof entry !== "object") return entry;
      const visit = entry as Visit;
      return {
        ...visit,
        name: typeof visit.name === "string" ? visit.name : "",
        graduateId: typeof visit.graduateId === "string" ? visit.graduateId : "",
      };
    }),
  };
}

function ensureTeam(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as State;
  if (!Array.isArray(record.sellers)) return value;
  const sellers = [...record.sellers];
  for (const person of sampleSellers()) {
    if (!sellers.some((seller) => seller.id === person.id)) sellers.push(person);
  }
  const accounts = Array.isArray(record.accounts) ? record.accounts.filter((account) => isAccount(account)) : [];
  for (const account of sampleAccounts()) {
    if (!accounts.some((item) => item.email === account.email)) accounts.push(account);
  }
  return { ...record, sellers, accounts };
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
    accounts?: Account[];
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
    visits = candidate.visits.map((visit) => ({
      ...visit,
      name: typeof visit.name === "string" ? visit.name : "",
      graduateId: typeof visit.graduateId === "string" ? visit.graduateId : "",
    }));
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
        name: person.name,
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
    accounts: Array.isArray(candidate.accounts) ? candidate.accounts.filter((account) => isAccount(account)) : [],
    prices: normalizeBook((candidate as { prices?: unknown }).prices),
    clauses: normalizeClauses((candidate as { clauses?: unknown }).clauses),
    groups: normalizeGroups((candidate as { groups?: unknown }).groups),
  };
  return isState(next) ? next : null;
}

let activeSession: SessionUser | null = null;
let sessionKnown = false;
let pullGen = 0;

function normalizeGroups(value: unknown): ProductionGroup[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const group = entry as ProductionGroup;
    if (typeof group.id !== "string" || typeof group.name !== "string" || !/^\d{4}-\d{2}$/.test(group.month)) return [];
    const itemIds = Array.isArray(group.itemIds) ? group.itemIds.filter((id) => typeof id === "string") : [];
    if (itemIds.length === 0) return [];
    return [{ id: group.id, name: group.name.slice(0, 40), month: group.month, itemIds, manual: group.manual === true }];
  });
}

function attachStudio(state: State): State {
  return {
    ...state,
    prices: normalizeBook(state.prices),
    clauses: normalizeClauses(state.clauses),
    groups: normalizeGroups(state.groups),
    albums: state.albums ?? [],
    stockBatches: state.stockBatches ?? [],
    stockMovements: state.stockMovements ?? [],
    installments: state.installments ?? [],
    ledgerEntries: state.ledgerEntries ?? [],
    settlements: state.settlements ?? [],
    settlementLines: state.settlementLines ?? [],
    tickets: state.tickets ?? [],
    ticketEvents: state.ticketEvents ?? [],
  };
}

function adopt(state: State, session: SessionUser): State {
  const sellers = state.sellers.some((person) => person.id === session.sellerId)
    ? state.sellers.map((person) =>
        person.id === session.sellerId
          ? { ...person, role: session.role, name: session.name || person.name, phone: session.phone || person.phone }
          : person,
      )
    : [...state.sellers, { id: session.sellerId, name: session.name || "Conta", phone: session.phone, role: session.role }];
  const accounts = state.accounts.some((account) => account.email === session.email)
    ? state.accounts.map((account) => (account.email === session.email ? { ...account, sellerId: session.sellerId } : account))
    : [...state.accounts, { id: `c-${session.sellerId}`, sellerId: session.sellerId, email: session.email }];
  return { ...state, sellers, accounts: accounts.map(stripAccount) };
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
      const packed = withVisits(withMontages(parsed));
      const prepared = ensureTeam(packed);
      const migrated = isState(prepared) ? prepared : migrate(packed);
      const teamed = migrated ? ensureTeam(migrated) : null;
      if (teamed && isState(teamed)) state = attachStudio(teamed);
      else {
        notice = "Os dados salvos neste navegador estavam incompletos. A operação começou vazia.";
      }
    }
  } catch {
    notice = "Não foi possível ler os dados salvos neste navegador. A operação começou vazia.";
  }
  state = { ...state, accounts: state.accounts.map(stripAccount) };
  current = { ready: true, state, notice, focus: null, viewerId: null, sessionKnown: false };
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
  let state = next.state;
  if (state) {
    if (activeSession) state = adopt(state, activeSession);
    state = { ...state, accounts: state.accounts.map(stripAccount) };
  }
  const ready: Snapshot = {
    ...next,
    state,
    viewerId: activeSession?.sellerId ?? null,
    sessionKnown,
  };
  current = ready;
  if (ready.ready && ready.state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(ready.state));
    } catch {
      current = {
        ...ready,
        notice: "Não há espaço neste navegador para guardar a operação.",
      };
    }
    scheduleSave(ready.state);
  }
  emit();
}

async function postJson(path: string, body: object): Promise<
  | ({ ok: true; message: string } & Partial<SessionUser>)
  | { ok: false; message: string }
> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as Partial<SessionUser> & { message?: string; error?: string };
    if (!response.ok) return { ok: false, message: data.error || "Não foi possível concluir." };
    return { ok: true, message: data.message || "Feito.", ...data };
  } catch {
    return { ok: false, message: "Não foi possível falar com o Sync." };
  }
}

let saveTimer = 0;
let applyingServer = false;
let operationReady = false;

async function saveOperation(state: State) {
  if (!activeSession || applyingServer) return;
  try {
    const response = await fetch("/api/operation", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state }),
    });
    if (!response.ok) {
      commit({ ...load(), notice: "Não foi possível guardar a operação no servidor." });
    }
  } catch {
    commit({ ...load(), notice: "Não foi possível guardar a operação no servidor." });
  }
}

function scheduleSave(state: State) {
  if (!activeSession || applyingServer || !operationReady) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    void saveOperation(state);
  }, 250);
}

async function pullOperation() {
  if (!activeSession) return;
  operationReady = false;
  try {
    const response = await fetch("/api/operation");
    if (!response.ok) {
      commit({ ...load(), notice: "Não foi possível abrir a operação." });
      return;
    }
    const data = (await response.json()) as { empty?: boolean; state?: State | null };
    const local = load().state;
    if (data.empty && local && (local.sales.length > 0 || local.graduates.length > 0 || local.visits.length > 0)) {
      await saveOperation(local);
      return;
    }
    if (data.state && isState(withVisits(withMontages(data.state)))) {
      applyingServer = true;
      const prepared = attachStudio(ensureTeam(withVisits(withMontages(data.state))) as State);
      commit({ ...load(), state: prepared, sessionKnown: true });
      applyingServer = false;
    }
  } catch {
    applyingServer = false;
    commit({ ...load(), notice: "Não foi possível abrir a operação." });
  }
  operationReady = true;
}

async function pullSession() {
  if (typeof window === "undefined") return;
  const gen = ++pullGen;
  let next: SessionUser | null = null;
  try {
    const response = await fetch("/api/auth/session");
    if (response.ok) {
      const data = (await response.json()) as Partial<SessionUser>;
      if (data && typeof data.sellerId === "string" && isRole(data.role) && typeof data.email === "string") {
        next = {
          sellerId: data.sellerId,
          role: data.role,
          email: data.email,
          name: typeof data.name === "string" ? data.name : "",
          phone: typeof data.phone === "string" ? data.phone : "",
        };
      }
    }
  } catch {
    next = null;
  }
  if (gen !== pullGen) return;
  activeSession = next;
  sessionKnown = true;
  commit({ ...load(), sessionKnown: true });
  if (next) await pullOperation();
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

let sessionWatchStarted = false;

export function useStore() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    if (sessionWatchStarted) return;
    sessionWatchStarted = true;
    void pullSession();
  }, []);

  return {
    ready: snapshot.ready,
    state: snapshot.state,
    notice: snapshot.notice,
    focus: snapshot.focus,
    viewerId: snapshot.viewerId,
    sessionKnown: snapshot.sessionKnown,
    dismissNotice,
    setFocus: (focus: Focus) => commit({ ...load(), focus }),
    reset: () => {
      try {
        localStorage.removeItem(KEY);
      } catch {
        // The server copy stays even if this browser cannot clear its cache.
      }
      loaded = false;
      void pullOperation();
    },
    logout: async () => {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  activeSession = null;
  sessionKnown = true;
  operationReady = false;
  pullGen += 1;
  commit({ ...load(), sessionKnown: true });
    },
    login: async (email: string, password: string) => {
      const result = await postJson("/api/auth/login", { email, password });
      if (!result.ok) return result;
      await pullSession();
      return { ok: true as const, message: "Login feito." };
    },
    register: async (input: { name: string; email: string; role: Role; password: string }) => {
      if (input.role === "admin") return { ok: false as const, message: "Só um admin cria outra conta de admin." };
      if (input.password.length < 3) return { ok: false as const, message: "A senha precisa de pelo menos 3 caracteres." };
      const result = await postJson("/api/auth/register", input);
      if (!result.ok || !result.sellerId || !isRole(result.role)) return result.ok ? { ok: false as const, message: "Não foi possível criar a conta." } : result;
      run((state) =>
        registerAccount(state, {
          id: result.sellerId ?? "",
          name: result.name || input.name,
          email: result.email || input.email,
          role: result.role ?? input.role,
          phone: result.phone,
        }),
      );
      await pullSession();
      return { ok: true as const, message: result.message };
    },
    addAccount: async (input: { name: string; email: string; role: Role; password: string; phone?: string }) => {
      if (input.password.length < 3) return { ok: false as const, message: "A senha precisa de pelo menos 3 caracteres." };
      if (activeSession?.role !== "admin") {
        return { ok: false as const, message: "Só o admin cria conta sem sair do próprio login." };
      }
      const result = await postJson("/api/auth/register", input);
      if (!result.ok || !result.sellerId || !isRole(result.role)) {
        return result.ok ? { ok: false as const, message: "Não foi possível criar a conta." } : result;
      }
      return run((state) =>
        registerAccount(state, {
          id: result.sellerId ?? "",
          name: result.name || input.name,
          email: result.email || input.email,
          role: result.role ?? input.role,
          phone: result.phone || input.phone,
        }),
      );
    },
    resetPassword: async (email: string, password: string, currentPassword = "") => {
      if (password.length < 3) return { ok: false as const, message: "A senha precisa de pelo menos 3 caracteres." };
      return postJson("/api/auth/password", { email, password, currentPassword });
    },
    placeUnitSale: (input: UnitSaleInput) =>
      run((state, today) => {
        const actor = state.sellers.find((person) => person.id === load().viewerId);
        if (!actor || (actor.role !== "admin" && actor.role !== "vendedor")) {
          return {
            state,
            result: { ok: false as const, message: "Entre com o login de vendedor ou admin para registrar a venda." },
          };
        }
        return placeUnitSale(state, { ...input, sellerId: actor.id }, today);
      }),
    setPrices: (sellerId: string, table: PriceBook["all"] | null) =>
      run((state) => setPrices(state, { actorId: load().viewerId ?? "", sellerId, table })),
    setClauses: (clauses: string[]) =>
      run((state) => setClauses(state, { actorId: load().viewerId ?? "", clauses })),
    setAccountRole: async (email: string, role: Role) => {
      if (activeSession?.role !== "admin") return { ok: false as const, message: "Só o admin muda o tipo de conta." };
      const result = await postJson("/api/auth/role", { email, role });
      if (!result.ok) return result;
      return run((state) => setAccountRole(state, { email, role }));
    },
    updateContract: (saleId: string, patch: ContractPatch) =>
      run((state) => updateContract(state, saleId, patch)),
    advanceItem: (saleId: string, itemId: string, tracking?: string) =>
      run((state, today) => advanceItem(state, saleId, itemId, today, tracking)),
    returnItem: (saleId: string, itemId: string, note: string) =>
      run((state, today) => returnItem(state, saleId, itemId, note, today)),
    cancelSale: (saleId: string) => run((state) => cancelSale(state, saleId)),
    saveGraduate: (id: string | null, draft: GraduateDraft, fileName: string | null) =>
      run((state) => saveGraduate(state, { id, draft, fileName })),
    scheduleVisit: (input: { sellerId: string; name: string; on: string; note: string }) =>
      run((state, today) => scheduleVisit(state, { ...input, actorId: load().viewerId ?? "" }, today)),
    cancelVisit: (visitId: string) =>
      run((state) => cancelVisit(state, { actorId: load().viewerId ?? "", visitId })),
    updateMontage: (montage: Montage) =>
      run((state, today) => writeMontage(state, { actorId: load().viewerId ?? "", montage, today })),
    updateProfile: (sellerId: string, phone: string, about: string) =>
      run((state) => updateProfile(state, { actorId: load().viewerId ?? "", sellerId, phone, about })),
    createGroup: (name: string, month: string, itemIds: string[]) =>
      run((state) => createProductionGroup(state, { actorId: load().viewerId ?? "", name, month, itemIds })),
    setTags: (input: { saleId?: string; itemId?: string; montageId?: string; tags: string[] }) =>
      run((state) => setProductionTags(state, { actorId: load().viewerId ?? "", ...input })),
    refreshOperation: () => pullOperation(),
  };
}
