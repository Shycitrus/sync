import "server-only";

import { randomUUID } from "node:crypto";
import { todayStamp } from "@/lib/dates";
import { sql, transaction } from "@/lib/server/db";
import type { SessionUser } from "@/lib/server/session";
import type { Sale, Seller, SupportTicket, TicketCategory, TicketEvent, TicketStatus } from "@/lib/types";
import { cleanText } from "@/lib/validate";

const CATEGORIES: TicketCategory[] = ["produto", "acessorio", "entrega", "pagamento", "album", "outro"];
const STATUSES: TicketStatus[] = ["aberto", "andamento", "resolvido"];

function parse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function canOpenTicket(session: SessionUser): boolean {
  return session.role === "admin" || session.role === "operador" || session.role === "vendedor";
}

async function loadSale(saleId: string): Promise<Sale | null> {
  const rows = await sql<{ payload: string }>("select payload from contracts where id = $1", [saleId]);
  return rows[0] ? parse<Sale>(rows[0].payload) : null;
}

async function loadSellers(): Promise<Seller[]> {
  const rows = await sql<{ sellers: string }>("select sellers from operation_meta where id = $1", ["studio"]);
  return rows[0] ? parse<Seller[]>(rows[0].sellers) ?? [] : [];
}

async function loadTicket(id: string): Promise<SupportTicket | null> {
  const rows = await sql<{ payload: string }>("select payload from support_tickets where id = $1", [id]);
  return rows[0] ? parse<SupportTicket>(rows[0].payload) : null;
}

function canSee(session: SessionUser, sale: Sale): boolean {
  return session.role !== "vendedor" || sale.sellerId === session.sellerId;
}

export async function createTicket(
  session: SessionUser,
  input: { saleId: string; category: string; description: string; ownerId: string },
): Promise<{ ok: true; ticket: SupportTicket } | { ok: false; message: string }> {
  if (!canOpenTicket(session)) return { ok: false, message: "O SAC fica com admin, operador e vendedor." };
  const sale = await loadSale(input.saleId);
  if (!sale) return { ok: false, message: "Escolha o contrato do formando." };
  if (!canSee(session, sale)) return { ok: false, message: "Esse contrato não está no seu acesso." };
  if (!CATEGORIES.includes(input.category as TicketCategory)) return { ok: false, message: "Escolha a categoria do atendimento." };
  const description = cleanText(input.description, 500);
  if (description.length < 3) return { ok: false, message: "Descreva o atendimento." };
  const sellers = await loadSellers();
  const owner = sellers.find((person) => person.id === (input.ownerId || session.sellerId));
  if (!owner) return { ok: false, message: "Escolha o responsável." };
  if (session.role === "vendedor" && owner.id !== session.sellerId) {
    return { ok: false, message: "O vendedor abre o protocolo no próprio nome." };
  }
  const today = todayStamp();
  const created = await transaction(async (query) => {
    const countRows = await query<{ n: number }>("select count(*)::int as n from support_tickets");
    const ticket: SupportTicket = {
      id: randomUUID(),
      number: `SAC-${1000 + Number(countRows[0]?.n ?? 0) + 1}`,
      saleId: sale.id,
      graduateId: sale.graduateId,
      category: input.category as TicketCategory,
      description,
      ownerId: owner.id,
      openedOn: today,
      updatedOn: today,
      status: "aberto",
    };
    await query(
      "insert into support_tickets (id, number, contract_id, owner_id, status, payload) values ($1, $2, $3, $4, $5, $6)",
      [ticket.id, ticket.number, ticket.saleId, ticket.ownerId, ticket.status, JSON.stringify(ticket)],
    );
    const event: TicketEvent = {
      id: randomUUID(),
      ticketId: ticket.id,
      on: today,
      actorId: session.sellerId,
      note: description,
      status: "aberto",
    };
    await query("insert into ticket_events (id, ticket_id, payload) values ($1, $2, $3)", [event.id, event.ticketId, JSON.stringify(event)]);
    return ticket;
  });
  return { ok: true, ticket: created };
}

export async function updateTicket(
  session: SessionUser,
  input: { ticketId: string; status: string; ownerId: string; note: string },
): Promise<{ ok: true; ticket: SupportTicket } | { ok: false; message: string }> {
  if (!canOpenTicket(session)) return { ok: false, message: "O SAC fica com admin, operador e vendedor." };
  const ticket = await loadTicket(input.ticketId);
  if (!ticket) return { ok: false, message: "Protocolo não encontrado." };
  const sale = await loadSale(ticket.saleId);
  if (!sale || !canSee(session, sale)) return { ok: false, message: "Esse protocolo não está no seu acesso." };
  if (!STATUSES.includes(input.status as TicketStatus)) return { ok: false, message: "Escolha o status do protocolo." };
  const note = cleanText(input.note, 500);
  if (note.length < 3) return { ok: false, message: "Escreva a interação." };
  const sellers = await loadSellers();
  const ownerId = input.ownerId || ticket.ownerId;
  const owner = sellers.find((person) => person.id === ownerId);
  if (!owner) return { ok: false, message: "Escolha o responsável." };
  if (session.role === "vendedor" && owner.id !== ticket.ownerId && owner.id !== session.sellerId) {
    return { ok: false, message: "O vendedor não troca o responsável para outra pessoa." };
  }
  const today = todayStamp();
  const next: SupportTicket = {
    ...ticket,
    ownerId: owner.id,
    status: input.status as TicketStatus,
    updatedOn: today,
  };
  await transaction(async (query) => {
    await query("update support_tickets set owner_id = $1, status = $2, payload = $3 where id = $4", [
      next.ownerId,
      next.status,
      JSON.stringify(next),
      next.id,
    ]);
    const event: TicketEvent = {
      id: randomUUID(),
      ticketId: next.id,
      on: today,
      actorId: session.sellerId,
      note,
      status: next.status,
    };
    await query("insert into ticket_events (id, ticket_id, payload) values ($1, $2, $3)", [event.id, event.ticketId, JSON.stringify(event)]);
  });
  return { ok: true, ticket: next };
}
