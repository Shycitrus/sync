import { addMonths } from "@/lib/dates";
import { roundMoney } from "@/lib/format";
import { saleTotal } from "@/lib/totals";
import type { Installment, LedgerEntry, Sale, Settlement, SettlementLine } from "@/lib/types";

export function toCents(value: number): number {
  return Math.round(roundMoney(value) * 100);
}

export function fromCents(cents: number): number {
  return roundMoney(cents / 100);
}

export function splitCents(totalCents: number, count: number): number[] {
  const parts = Array.from({ length: count }, () => Math.floor(totalCents / count));
  parts[count - 1] += totalCents - parts[0] * count;
  return parts;
}

export function plannedInstallments(sale: Sale): { number: number; dueOn: string; amountCents: number }[] {
  const count = Math.max(1, sale.installments || 1);
  const amounts = splitCents(toCents(saleTotal(sale)), count);
  return amounts.map((amountCents, index) => ({
    number: index + 1,
    dueOn: addMonths(sale.createdOn, index),
    amountCents,
  }));
}

export function installmentPaid(installmentId: string, entries: LedgerEntry[]): number {
  return entries
    .filter((entry) => entry.installmentId === installmentId)
    .reduce((sum, entry) => sum + (entry.kind === "pagamento" ? entry.amountCents : -entry.amountCents), 0);
}

export function installmentOpen(installment: Installment, entries: LedgerEntry[]): number {
  return Math.max(0, installment.amountCents - installmentPaid(installment.id, entries));
}

export function contractOpen(saleId: string, installments: Installment[], entries: LedgerEntry[]): number {
  return installments
    .filter((installment) => installment.saleId === saleId)
    .reduce((sum, installment) => sum + installmentOpen(installment, entries), 0);
}

export function contractPaid(saleId: string, entries: LedgerEntry[]): number {
  return entries
    .filter((entry) => entry.saleId === saleId)
    .reduce((sum, entry) => sum + (entry.kind === "pagamento" ? entry.amountCents : -entry.amountCents), 0);
}

export function isOverdue(installment: Installment, entries: LedgerEntry[], today: string): boolean {
  return installment.dueOn < today && installmentOpen(installment, entries) > 0;
}

export function settlementBalance(lines: SettlementLine[]): number {
  return lines.reduce((sum, line) => sum + line.amountCents, 0);
}

export function signedEntry(entry: LedgerEntry): number {
  return entry.kind === "pagamento" ? entry.amountCents : -entry.amountCents;
}

export function openSettlement(settlements: Settlement[], sellerId: string): Settlement | undefined {
  return settlements.find((entry) => entry.sellerId === sellerId && entry.status === "aberto");
}
