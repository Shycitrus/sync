import { formatDay } from "@/lib/format";
import type { Graduate, Sale, Seller, State } from "@/lib/types";

export function findSeller(state: State, id: string): Seller | null {
  return state.sellers.find((item) => item.id === id) ?? null;
}

export function findGraduate(state: State, id: string): Graduate | null {
  return state.graduates.find((item) => item.id === id) ?? null;
}

export function findSale(state: State, id: string): Sale | null {
  return state.sales.find((item) => item.id === id) ?? null;
}

export function unitIdOf(graduate: Pick<Graduate, "institution" | "ceremonyOn"> | null | undefined): string {
  const school = graduate?.institution.trim() ?? "";
  const ceremonyOn = graduate?.ceremonyOn.trim() ?? "";
  if (!school || !ceremonyOn) return "";
  return `${school}|${ceremonyOn}`;
}

export function unitLabel(graduate: Pick<Graduate, "institution" | "ceremonyOn"> | null | undefined): string {
  const school = graduate?.institution.trim() ?? "";
  if (!school) return "Sem unidade";
  const ceremonyOn = graduate?.ceremonyOn.trim() ?? "";
  return ceremonyOn ? `${school} · ${formatDay(ceremonyOn)}` : school;
}
