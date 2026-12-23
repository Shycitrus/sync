import "server-only";

import { randomUUID } from "node:crypto";
import { todayStamp } from "@/lib/dates";
import {
  installmentOpen,
  installmentPaid,
  plannedInstallments,
  signedEntry,
  toCents,
} from "@/lib/finance";
import { sql, transaction } from "@/lib/server/db";
import type { SessionUser } from "@/lib/server/session";
import type { Installment, LedgerEntry, Sale, SaleItem, Seller, Settlement, SettlementLine } from "@/lib/types";
import { cleanText } from "@/lib/validate";

function canUse(session: SessionUser): boolean {
  return session.role === "admin" || session.role === "vendedor";
}

function owns(session: SessionUser, sellerId: string): boolean {
  return session.role === "admin" || session.sellerId === sellerId;
}

function parse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function loadSale(saleId: string): Promise<Sale | null> {
  const rows = await sql<{ payload: string }>("select payload from contracts where id = $1", [saleId]);
  const sale = rows[0] ? parse<Sale>(rows[0].payload) : null;
  if (!sale) return null;
  const items = await sql<{ payload: string }>("select payload from contract_items where contract_id = $1", [saleId]);
  sale.items = items.flatMap((row) => {
    const item = parse<SaleItem>(row.payload);
    return item ? [item] : [];
  });
  return sale;
}

async function loadSellers(): Promise<Seller[]> {
  const rows = await sql<{ sellers: string }>("select sellers from operation_meta where id = $1", ["studio"]);
  return rows[0] ? parse<Seller[]>(rows[0].sellers) ?? [] : [];
}

export async function ensureInstallments(sales: Sale[]): Promise<void> {
  const existing = await sql<{ contract_id: string; n: number }>(
    "select contract_id, count(*)::int as n from installments group by contract_id",
  );
  const have = new Map(existing.map((row) => [row.contract_id, Number(row.n)]));
  const paid = new Set(
    (await sql<{ contract_id: string }>("select distinct contract_id from ledger_entries")).map((row) => row.contract_id),
  );
  for (const sale of sales) {
    const planned = plannedInstallments(sale);
    const count = have.get(sale.id) ?? 0;
    if (count === planned.length) continue;
    if (count > 0 && paid.has(sale.id)) continue;
    await transaction(async (query) => {
      if (count > 0) await query("delete from installments where contract_id = $1", [sale.id]);
      for (const item of planned) {
        const installment: Installment = {
          id: randomUUID(),
          saleId: sale.id,
          number: item.number,
          dueOn: item.dueOn,
          amountCents: item.amountCents,
        };
        await query(
          "insert into installments (id, contract_id, number, due_on, amount_cents, payload) values ($1, $2, $3, $4, $5, $6)",
          [installment.id, installment.saleId, installment.number, installment.dueOn, installment.amountCents, JSON.stringify(installment)],
        );
      }
    });
  }
}

async function loadInstallment(id: string): Promise<Installment | null> {
  const rows = await sql<{ payload: string }>("select payload from installments where id = $1", [id]);
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].payload) as Installment;
  } catch {
    return null;
  }
}

async function loadEntries(installmentId: string): Promise<LedgerEntry[]> {
  const rows = await sql<{ payload: string }>("select payload from ledger_entries where installment_id = $1", [installmentId]);
  return rows.flatMap((row) => {
    try {
      return [JSON.parse(row.payload) as LedgerEntry];
    } catch {
      return [];
    }
  });
}

export async function recordPayment(
  session: SessionUser,
  input: { installmentId: string; amount: number; note: string },
): Promise<{ ok: true; entry: LedgerEntry } | { ok: false; message: string }> {
  if (!canUse(session)) return { ok: false, message: "O financeiro fica com admin e vendedor." };
  const installment = await loadInstallment(input.installmentId);
  if (!installment) return { ok: false, message: "Parcela não encontrada." };
  const sale = await loadSale(installment.saleId);
  if (!sale || !owns(session, sale.sellerId)) return { ok: false, message: "Essa parcela não está no seu acerto." };
  const amountCents = toCents(input.amount);
  if (!Number.isInteger(amountCents) || amountCents <= 0) return { ok: false, message: "Informe um valor maior que zero." };
  const entries = await loadEntries(installment.id);
  const open = installmentOpen(installment, entries);
  if (amountCents > open) return { ok: false, message: "O pagamento não pode passar do saldo da parcela." };
  const entry: LedgerEntry = {
    id: randomUUID(),
    saleId: sale.id,
    installmentId: installment.id,
    sellerId: sale.sellerId,
    kind: "pagamento",
    amountCents,
    on: todayStamp(),
    actorId: session.sellerId,
    note: cleanText(input.note, 200),
  };
  await sql(
    "insert into ledger_entries (id, contract_id, installment_id, seller_id, kind, amount_cents, entry_on, payload) values ($1, $2, $3, $4, $5, $6, $7, $8)",
    [entry.id, entry.saleId, entry.installmentId, entry.sellerId, entry.kind, entry.amountCents, entry.on, JSON.stringify(entry)],
  );
  return { ok: true, entry };
}

export async function recordReversal(
  session: SessionUser,
  input: { installmentId: string; amount: number; note: string },
): Promise<{ ok: true; entry: LedgerEntry } | { ok: false; message: string }> {
  if (!canUse(session)) return { ok: false, message: "O financeiro fica com admin e vendedor." };
  const installment = await loadInstallment(input.installmentId);
  if (!installment) return { ok: false, message: "Parcela não encontrada." };
  const sale = await loadSale(installment.saleId);
  if (!sale || !owns(session, sale.sellerId)) return { ok: false, message: "Essa parcela não está no seu acerto." };
  const amountCents = toCents(input.amount);
  if (!Number.isInteger(amountCents) || amountCents <= 0) return { ok: false, message: "Informe um valor maior que zero." };
  const entries = await loadEntries(installment.id);
  const paid = installmentPaid(installment.id, entries);
  if (amountCents > paid) return { ok: false, message: "O estorno não pode passar do que já foi pago." };
  const entry: LedgerEntry = {
    id: randomUUID(),
    saleId: sale.id,
    installmentId: installment.id,
    sellerId: sale.sellerId,
    kind: "estorno",
    amountCents,
    on: todayStamp(),
    actorId: session.sellerId,
    note: cleanText(input.note, 200),
  };
  await sql(
    "insert into ledger_entries (id, contract_id, installment_id, seller_id, kind, amount_cents, entry_on, payload) values ($1, $2, $3, $4, $5, $6, $7, $8)",
    [entry.id, entry.saleId, entry.installmentId, entry.sellerId, entry.kind, entry.amountCents, entry.on, JSON.stringify(entry)],
  );
  return { ok: true, entry };
}

export async function openSellerSettlement(
  session: SessionUser,
  sellerId: string,
): Promise<{ ok: true; settlement: Settlement } | { ok: false; message: string }> {
  if (!canUse(session)) return { ok: false, message: "O acerto fica com admin e vendedor." };
  const sellers = await loadSellers();
  const seller = sellers.find((person) => person.id === sellerId);
  if (!seller || (seller.role !== "vendedor" && seller.role !== "admin")) {
    return { ok: false, message: "Escolha o representante do acerto." };
  }
  if (!owns(session, seller.id)) return { ok: false, message: "Você só abre o próprio acerto." };
  const settlements = (await sql<{ payload: string }>("select payload from settlements")).flatMap((row) => {
    const item = parse<Settlement>(row.payload);
    return item ? [item] : [];
  });
  if (settlements.some((entry) => entry.sellerId === seller.id && entry.status === "aberto")) {
    return { ok: false, message: "Esse representante já tem um acerto em aberto." };
  }
  const taken = new Set(
    (await sql<{ entry_id: string }>("select entry_id from settlement_lines")).map((row) => row.entry_id),
  );
  const entries = (await sql<{ payload: string }>("select payload from ledger_entries where seller_id = $1", [seller.id])).flatMap((row) => {
    const item = parse<LedgerEntry>(row.payload);
    return item && !taken.has(item.id) ? [item] : [];
  });
  if (entries.length === 0) return { ok: false, message: "Não há lançamento novo para este acerto." };
  const count = settlements.length + 1;
  const settlement: Settlement = {
    id: randomUUID(),
    number: `AC-${1000 + count}`,
    sellerId: seller.id,
    createdOn: todayStamp(),
    paidOn: "",
    status: "aberto",
    note: "",
  };
  await transaction(async (query) => {
    await query("insert into settlements (id, seller_id, number, status, payload) values ($1, $2, $3, $4, $5)", [
      settlement.id,
      settlement.sellerId,
      settlement.number,
      settlement.status,
      JSON.stringify(settlement),
    ]);
    for (const entry of entries) {
      const line: SettlementLine = {
        id: randomUUID(),
        settlementId: settlement.id,
        entryId: entry.id,
        amountCents: signedEntry(entry),
      };
      await query("insert into settlement_lines (id, settlement_id, entry_id, amount_cents, payload) values ($1, $2, $3, $4, $5)", [
        line.id,
        line.settlementId,
        line.entryId,
        line.amountCents,
        JSON.stringify(line),
      ]);
    }
  });
  return { ok: true, settlement };
}

export async function paySettlement(
  session: SessionUser,
  settlementId: string,
): Promise<{ ok: true; settlement: Settlement } | { ok: false; message: string }> {
  if (session.role !== "admin") return { ok: false, message: "Só o admin marca o acerto como pago." };
  return transaction(async (query) => {
    const rows = await query<{ payload: string; status: string }>("select payload, status from settlements where id = $1", [settlementId]);
    if (!rows[0]) return { ok: false as const, message: "Acerto não encontrado." };
    const settlement = JSON.parse(rows[0].payload) as Settlement;
    if (rows[0].status === "pago" || settlement.status === "pago") {
      return { ok: false as const, message: "Acerto pago não se edita. O estorno fica num lançamento novo." };
    }
    const next = { ...settlement, status: "pago" as const, paidOn: todayStamp() };
    await query("update settlements set status = $1, payload = $2 where id = $3", [next.status, JSON.stringify(next), next.id]);
    return { ok: true as const, settlement: next };
  });
}
