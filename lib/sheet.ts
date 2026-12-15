import { addMonths } from "@/lib/dates";
import type { Stage } from "@/lib/types";

export type SheetStatus = "Finalizado" | "Pendente" | "Atrasado";

export function sheetStatus(createdOn: string, stage: Stage, today: string): SheetStatus {
  if (stage === "entregue") return "Finalizado";
  if (addMonths(createdOn, 3) < today) return "Atrasado";
  return "Pendente";
}

function cell(value: string): string {
  const text = value.replace(/\r?\n/g, " ").trim();
  if (/[;"\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildSheet(rows: string[][]): string {
  const lines = rows.map((row) => row.map(cell).join(";"));
  return `\uFEFF${lines.join("\r\n")}`;
}
