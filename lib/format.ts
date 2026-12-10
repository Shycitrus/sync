import { diffDays } from "@/lib/dates";

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatMoney(value: number): string {
  return money.format(roundMoney(value));
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMonth(stamp: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(stamp);
  if (!match) return "—";
  const text = new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDay(stamp: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(stamp);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatShort(stamp: string): string {
  const [, month, day] = stamp.split("-");
  return `${day}/${month}`;
}

export function formatLong(stamp: string): string {
  const [year, month, day] = stamp.split("-").map(Number);
  const text = new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatPct(value: number): string {
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function duePhrase(
  dueOn: string,
  today: string,
  open: boolean,
): string {
  if (!open) return formatDay(dueOn);
  if (dueOn < today) {
    const days = diffDays(today, dueOn);
    return days === 1 ? "Venceu ontem" : `Venceu há ${days} dias`;
  }
  if (dueOn === today) return "Vence hoje";
  const days = diffDays(dueOn, today);
  return days === 1 ? "Vence amanhã" : `Vence em ${days} dias`;
}

export function moneyInput(value: number): string {
  return roundMoney(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseDecimal(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  let normalized = trimmed.replace(/\s/g, "");
  if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}
