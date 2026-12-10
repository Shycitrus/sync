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
