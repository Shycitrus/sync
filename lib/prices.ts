import { CLAUSES, PRODUCTS } from "@/lib/catalog";
import type { PriceBook, PriceKey, PriceTable } from "@/lib/types";

export const PRICE_KEYS: PriceKey[] = ["album", "diploma", "foto_tela", "revista", "album_estojo", "digital"];

export const DIGITAL_PRICE = 120;

export function defaultPriceTable(): PriceTable {
  return {
    album: PRODUCTS.album.price,
    diploma: PRODUCTS.diploma.price,
    foto_tela: PRODUCTS.foto_tela.price,
    revista: PRODUCTS.revista.price,
    album_estojo: PRODUCTS.album_estojo.price,
    digital: DIGITAL_PRICE,
  };
}

export function defaultClauses(): string[] {
  return [...CLAUSES];
}

export function priceLabel(key: PriceKey): string {
  if (key === "digital") return "Arquivo digital";
  return PRODUCTS[key].label;
}

export function priceFor(book: PriceBook, sellerId: string, key: PriceKey): number {
  const own = book.users[sellerId]?.[key];
  if (typeof own === "number") return own;
  return book.all[key];
}

function money(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 999999) return null;
  return Math.round(value * 100) / 100;
}

export function normalizeBook(value: unknown): PriceBook {
  const all = defaultPriceTable();
  const users: PriceBook["users"] = {};
  if (!value || typeof value !== "object") return { all, users };
  const record = value as { all?: unknown; users?: unknown };
  if (record.all && typeof record.all === "object") {
    const row = record.all as Record<string, unknown>;
    for (const key of PRICE_KEYS) {
      const number = money(row[key]);
      if (number !== null) all[key] = number;
    }
  }
  if (record.users && typeof record.users === "object") {
    for (const [id, row] of Object.entries(record.users as Record<string, unknown>)) {
      if (!/^[a-z0-9-]{2,40}$/i.test(id) || !row || typeof row !== "object") continue;
      const next: Partial<PriceTable> = {};
      const source = row as Record<string, unknown>;
      for (const key of PRICE_KEYS) {
        const number = money(source[key]);
        if (number !== null) next[key] = number;
      }
      if (Object.keys(next).length > 0) users[id] = next;
    }
  }
  return { all, users };
}

export function normalizeClauses(value: unknown): string[] {
  if (!Array.isArray(value)) return defaultClauses();
  const clauses = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().replace(/\s+/g, " ").slice(0, 400))
    .filter(Boolean)
    .slice(0, 20);
  return clauses.length > 0 ? clauses : defaultClauses();
}
