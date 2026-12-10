import { addMonths, diffDays } from "@/lib/dates";
import type { ItemKind } from "@/lib/types";

export type AlbumPace = "ok" | "perto" | "atrasado";

export function isAlbum(kind: ItemKind): boolean {
  return kind === "album" || kind === "album_estojo";
}

export function albumPace(from: string, today: string): AlbumPace {
  const due = addMonths(from, 3);
  const left = diffDays(due, today);
  if (left < 0) return "atrasado";
  if (left <= 30) return "perto";
  return "ok";
}

export function albumPaceLabel(pace: AlbumPace): string {
  if (pace === "atrasado") return "Passou de 3 meses";
  if (pace === "perto") return "Chegando nos 3 meses";
  return "Dentro do prazo";
}

export function albumPaceClass(pace: AlbumPace): string {
  if (pace === "atrasado") return "bg-red-50 ring-red-500";
  if (pace === "perto") return "bg-amber-50 ring-amber-500";
  return "bg-emerald-50 ring-emerald-600";
}
