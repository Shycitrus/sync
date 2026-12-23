import { isAlbum } from "@/lib/album";
import { formatDay } from "@/lib/format";
import { findGraduate } from "@/lib/lookup";
import type { ProductionGroup, Sale, State } from "@/lib/types";

const SKIP = new Set([
  "de",
  "da",
  "do",
  "dos",
  "das",
  "e",
  "em",
  "no",
  "na",
  "nas",
  "nos",
  "colegio",
  "escola",
  "faculdade",
  "universidade",
  "centro",
  "educacional",
  "instituto",
  "uniao",
  "ensino",
  "fundamental",
  "medio",
  "tecnico",
  "sao",
]);

export function groupKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function familyLabel(institution: string): string {
  const tokens = institution
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2 && !SKIP.has(token));
  const word = tokens[0] ?? "Outros";
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function assignAlbums(state: State, sale: Sale): State {
  const graduate = findGraduate(state, sale.graduateId);
  const month = sale.createdOn.slice(0, 7);
  const school = graduate?.institution.trim() || familyLabel(graduate?.institution ?? "");
  const ceremonyOn = graduate?.ceremonyOn.trim() ?? "";
  const name = ceremonyOn ? `${school} · ${formatDay(ceremonyOn)}` : familyLabel(school);
  const key = groupKey(name);
  let groups = [...(state.groups ?? [])];
  for (const item of sale.items) {
    if (!isAlbum(item.kind)) continue;
    if (groups.some((group) => group.itemIds.includes(item.id))) continue;
    const match = groups.find((group) => group.month === month && groupKey(group.name) === key);
    if (match) {
      groups = groups.map((group) =>
        group.id === match.id ? { ...group, itemIds: [...group.itemIds, item.id] } : group,
      );
      continue;
    }
    const created: ProductionGroup = {
      id: `g-${item.id}`,
      name,
      month,
      itemIds: [item.id],
      manual: false,
    };
    groups = [created, ...groups];
  }
  return { ...state, groups };
}
