import "server-only";

import { createSeed } from "@/lib/seed";
import { sql, transaction } from "@/lib/server/db";
import type { SessionUser } from "@/lib/server/session";
import { isAlbum } from "@/lib/album";
import { ensureInstallments } from "@/lib/server/finance";
import type { AlbumRecord, Graduate, Installment, LedgerEntry, Montage, ProductionGroup, Sale, SaleItem, Seller, Settlement, SettlementLine, State, StockBatch, StockMovement, SupportTicket, TicketEvent, Visit } from "@/lib/types";

const META = "studio";

function parse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function unitIdFor(graduate: Graduate | undefined): { id: string; school: string; ceremonyOn: string; pending: boolean } {
  const school = graduate?.institution.trim() ?? "";
  const ceremonyOn = graduate?.ceremonyOn.trim() ?? "";
  if (!school || !ceremonyOn) {
    return { id: "pending", school: "", ceremonyOn: "", pending: true };
  }
  const id = `u-${school.toLocaleLowerCase("pt-BR")}-${ceremonyOn}`.slice(0, 180);
  return { id, school, ceremonyOn, pending: false };
}

export async function readOperation(): Promise<State | null> {
  const meta = await sql<{
    seq: number;
    sale_seq: number;
    prices: string;
    clauses: string;
    sellers: string;
    accounts: string;
  }>("select seq, sale_seq, prices, clauses, sellers, accounts from operation_meta where id = $1", [META]);
  if (!meta[0]) return null;
  const graduates = (await sql<{ payload: string }>("select payload from graduates")).map((row) => parse<Graduate>(row.payload, null as unknown as Graduate)).filter(Boolean);
  const contracts = await sql<{ payload: string }>("select payload from contracts");
  const items = await sql<{ contract_id: string; payload: string }>("select contract_id, payload from contract_items");
  const sales: Sale[] = contracts.map((row) => {
    const sale = parse<Sale>(row.payload, null as unknown as Sale);
    sale.items = items.filter((item) => item.contract_id === sale.id).map((item) => parse<SaleItem>(item.payload, null as unknown as SaleItem)).filter(Boolean);
    return sale;
  }).filter((sale) => sale && typeof sale.id === "string");
  const visits = (await sql<{ payload: string }>("select payload from visits")).map((row) => parse<Visit>(row.payload, null as unknown as Visit)).filter(Boolean);
  const montages = (await sql<{ payload: string }>("select payload from montages")).map((row) => parse<Montage>(row.payload, null as unknown as Montage)).filter(Boolean);
  const groups = (await sql<{ payload: string }>("select payload from production_groups")).map((row) => parse<ProductionGroup>(row.payload, null as unknown as ProductionGroup)).filter(Boolean);
  const units = (await sql<{ id: string; school: string; ceremony_on: string; pending: boolean }>(
    "select id, school, ceremony_on, pending from units where pending = false",
  )).map((row) => ({ id: row.id, school: row.school, ceremonyOn: row.ceremony_on }));
  const albums = (await sql<{ payload: string }>("select payload from albums")).map((row) => parse<AlbumRecord>(row.payload, null as unknown as AlbumRecord)).filter(Boolean);
  const stockBatches = (await sql<{ payload: string }>("select payload from stock_batches")).map((row) => parse<StockBatch>(row.payload, null as unknown as StockBatch)).filter(Boolean);
  const stockMovements = (await sql<{ payload: string }>("select payload from stock_movements")).map((row) => parse<StockMovement>(row.payload, null as unknown as StockMovement)).filter(Boolean);
  await ensureInstallments(sales);
  const installments = (await sql<{ payload: string }>("select payload from installments")).map((row) => parse<Installment>(row.payload, null as unknown as Installment)).filter(Boolean);
  const ledgerEntries = (await sql<{ payload: string }>("select payload from ledger_entries")).map((row) => parse<LedgerEntry>(row.payload, null as unknown as LedgerEntry)).filter(Boolean);
  const settlements = (await sql<{ payload: string }>("select payload from settlements")).map((row) => parse<Settlement>(row.payload, null as unknown as Settlement)).filter(Boolean);
  const settlementLines = (await sql<{ payload: string }>("select payload from settlement_lines")).map((row) => parse<SettlementLine>(row.payload, null as unknown as SettlementLine)).filter(Boolean);
  const tickets = (await sql<{ payload: string }>("select payload from support_tickets")).map((row) => parse<SupportTicket>(row.payload, null as unknown as SupportTicket)).filter(Boolean);
  const ticketEvents = (await sql<{ payload: string }>("select payload from ticket_events")).map((row) => parse<TicketEvent>(row.payload, null as unknown as TicketEvent)).filter(Boolean);
  const seed = createSeed("");
  return {
    seq: meta[0].seq,
    saleSeq: meta[0].sale_seq,
    sellers: parse<Seller[]>(meta[0].sellers, seed.sellers),
    accounts: parse(meta[0].accounts, seed.accounts),
    prices: parse(meta[0].prices, seed.prices),
    clauses: parse(meta[0].clauses, seed.clauses),
    graduates,
    sales,
    visits,
    montages,
    groups,
    units,
    albums: linkSoldAlbums(albums, sales),
    stockBatches,
    stockMovements,
    installments,
    ledgerEntries,
    settlements,
    settlementLines,
    tickets,
    ticketEvents,
  };
}

export function linkSoldAlbums(albums: AlbumRecord[], sales: Sale[]): AlbumRecord[] {
  return albums.map((album) => {
    const sale = sales.find(
      (entry) => entry.graduateId === album.graduateId && entry.cancelled !== true && entry.items.some((item) => isAlbum(item.kind)),
    );
    return { ...album, saleId: sale?.id ?? "" };
  });
}

export function visibleOperation(state: State, session: SessionUser): State {
  if (session.role !== "vendedor") return state;
  const sales = state.sales.filter((sale) => sale.sellerId === session.sellerId);
  const visits = state.visits.filter((visit) => visit.sellerId === session.sellerId);
  const graduateIds = new Set([...sales.map((sale) => sale.graduateId), ...visits.map((visit) => visit.graduateId)]);
  return {
    ...state,
    sales,
    visits,
    graduates: state.graduates.filter((graduate) => graduateIds.has(graduate.id) || Boolean(graduate.contractNumber)),
    albums: [],
    stockBatches: [],
    stockMovements: [],
    installments: (state.installments ?? []).filter((entry) => sales.some((sale) => sale.id === entry.saleId)),
    ledgerEntries: (state.ledgerEntries ?? []).filter((entry) => entry.sellerId === session.sellerId),
    settlements: (state.settlements ?? []).filter((entry) => entry.sellerId === session.sellerId),
    settlementLines: (state.settlementLines ?? []).filter((line) =>
      (state.settlements ?? []).some((settlement) => settlement.id === line.settlementId && settlement.sellerId === session.sellerId),
    ),
    tickets: (state.tickets ?? []).filter((ticket) => sales.some((sale) => sale.id === ticket.saleId)),
    ticketEvents: (state.ticketEvents ?? []).filter((event) =>
      (state.tickets ?? []).some((ticket) => ticket.id === event.ticketId && sales.some((sale) => sale.id === ticket.saleId)),
    ),
  };
}

function operationEmpty(state: State | null): boolean {
  return !state || (state.sales.length === 0 && state.graduates.length === 0 && state.visits.length === 0);
}

export async function writeOperation(incoming: State, session: SessionUser): Promise<State> {
  const current = await readOperation();
  const base = current ?? createSeed("");
  const next = mergeOperation(base, incoming, session, operationEmpty(current));
  await transaction(async (query) => {
    await query("delete from contract_items");
    await query("delete from contracts");
    await query("delete from graduates");
    await query("delete from visits");
    await query("delete from montages");
    await query("delete from production_groups");
    await query("delete from units");
    await query("delete from albums");
    await query("delete from stock_batches");
    await query("delete from stock_movements");
    const units = new Map<string, { id: string; school: string; ceremonyOn: string; pending: boolean }>();
    units.set("pending", { id: "pending", school: "", ceremonyOn: "", pending: true });
    for (const unit of next.units ?? []) {
      if (!unit.school.trim() || !unit.ceremonyOn.trim()) continue;
      units.set(unit.id, { id: unit.id, school: unit.school, ceremonyOn: unit.ceremonyOn, pending: false });
    }
    for (const graduate of next.graduates) {
      const unit = unitIdFor(graduate);
      units.set(unit.id, unit);
    }
    for (const unit of units.values()) {
      await query("insert into units (id, school, ceremony_on, pending) values ($1, $2, $3, $4)", [
        unit.id,
        unit.school,
        unit.ceremonyOn,
        unit.pending,
      ]);
    }
    for (const graduate of next.graduates) {
      await query("insert into graduates (id, unit_id, payload) values ($1, $2, $3)", [
        graduate.id,
        unitIdFor(graduate).id,
        JSON.stringify(graduate),
      ]);
    }
    for (const sale of next.sales) {
      const graduate = next.graduates.find((person) => person.id === sale.graduateId);
      const { items, ...rest } = sale;
      await query(
        "insert into contracts (id, number, seller_id, graduate_id, unit_id, payload) values ($1, $2, $3, $4, $5, $6)",
        [sale.id, sale.number, sale.sellerId, sale.graduateId, unitIdFor(graduate).id, JSON.stringify({ ...rest, items: [] })],
      );
      for (const item of items) {
        await query("insert into contract_items (id, contract_id, stage, payload) values ($1, $2, $3, $4)", [
          item.id,
          sale.id,
          item.stage,
          JSON.stringify(item),
        ]);
      }
    }
    for (const visit of next.visits) {
      await query("insert into visits (id, seller_id, payload) values ($1, $2, $3)", [visit.id, visit.sellerId, JSON.stringify(visit)]);
    }
    for (const montage of next.montages) {
      await query("insert into montages (id, sale_id, payload) values ($1, $2, $3)", [montage.id, montage.saleId, JSON.stringify(montage)]);
    }
    for (const group of next.groups ?? []) {
      await query("insert into production_groups (id, payload) values ($1, $2)", [group.id, JSON.stringify(group)]);
    }
    for (const album of linkSoldAlbums(next.albums ?? [], next.sales)) {
      await query("insert into albums (id, unit_id, graduate_id, number, payload) values ($1, $2, $3, $4, $5)", [
        album.id,
        album.unitId,
        album.graduateId,
        album.number,
        JSON.stringify(album),
      ]);
    }
    for (const batch of next.stockBatches ?? []) {
      await query("insert into stock_batches (id, number, seller_id, status, payload) values ($1, $2, $3, $4, $5)", [
        batch.id,
        batch.number,
        batch.sellerId,
        batch.status,
        JSON.stringify(batch),
      ]);
    }
    for (const movement of next.stockMovements ?? []) {
      await query("insert into stock_movements (id, album_id, batch_id, payload) values ($1, $2, $3, $4)", [
        movement.id,
        movement.albumId,
        movement.batchId,
        JSON.stringify(movement),
      ]);
    }
    await query(
      `insert into operation_meta (id, seq, sale_seq, prices, clauses, sellers, accounts)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (id) do update set seq = excluded.seq, sale_seq = excluded.sale_seq, prices = excluded.prices, clauses = excluded.clauses, sellers = excluded.sellers, accounts = excluded.accounts`,
      [META, next.seq, next.saleSeq, JSON.stringify(next.prices), JSON.stringify(next.clauses), JSON.stringify(next.sellers), JSON.stringify(next.accounts)],
    );
  });
  await ensureInstallments(next.sales);
  return (await readOperation()) ?? next;
}

function mergeOperation(current: State, incoming: State, session: SessionUser, replaceAll: boolean): State {
  if (session.role === "admin" || replaceAll) {
    return {
      ...current,
      ...incoming,
      groups: incoming.groups ?? [],
      sales: incoming.sales,
      visits: incoming.visits,
      montages: incoming.montages,
      graduates: mergeById(current.graduates, incoming.graduates),
      units: mergeById(current.units ?? [], incoming.units ?? []),
      albums: current.albums ?? [],
      stockBatches: current.stockBatches ?? [],
      stockMovements: current.stockMovements ?? [],
      installments: current.installments ?? [],
      ledgerEntries: current.ledgerEntries ?? [],
      settlements: current.settlements ?? [],
      settlementLines: current.settlementLines ?? [],
      tickets: current.tickets ?? [],
      ticketEvents: current.ticketEvents ?? [],
    };
  }
  if (session.role === "vendedor") {
    const ownSales = incoming.sales.filter((sale) => sale.sellerId === session.sellerId);
    const ownVisits = incoming.visits.filter((visit) => visit.sellerId === session.sellerId);
    const keptSales = current.sales.filter((sale) => sale.sellerId !== session.sellerId);
    const keptVisits = current.visits.filter((visit) => visit.sellerId !== session.sellerId);
    const graduates = [...current.graduates];
    for (const graduate of incoming.graduates) {
      const index = graduates.findIndex((person) => person.id === graduate.id);
      if (index >= 0) graduates[index] = graduate;
      else graduates.push(graduate);
    }
    return {
      ...current,
      seq: Math.max(current.seq, incoming.seq),
      saleSeq: Math.max(current.saleSeq, incoming.saleSeq),
      sellers: mergeSellers(current.sellers, incoming.sellers, session),
      sales: [...keptSales, ...ownSales],
      visits: [...keptVisits, ...ownVisits],
      graduates,
      montages: incoming.montages,
      units: mergeById(current.units ?? [], incoming.units ?? []),
      albums: current.albums ?? [],
      stockBatches: current.stockBatches ?? [],
      stockMovements: current.stockMovements ?? [],
      installments: current.installments ?? [],
      ledgerEntries: current.ledgerEntries ?? [],
      settlements: current.settlements ?? [],
      settlementLines: current.settlementLines ?? [],
      tickets: current.tickets ?? [],
      ticketEvents: current.ticketEvents ?? [],
    };
  }
  const sales = current.sales.map((sale) => {
    const updated = incoming.sales.find((entry) => entry.id === sale.id);
    return updated ?? sale;
  });
  return {
    ...current,
    sales,
    montages: incoming.montages,
    groups: incoming.groups ?? current.groups,
    units: current.units ?? [],
    albums: current.albums ?? [],
    stockBatches: current.stockBatches ?? [],
    stockMovements: current.stockMovements ?? [],
    installments: current.installments ?? [],
    ledgerEntries: current.ledgerEntries ?? [],
    settlements: current.settlements ?? [],
    settlementLines: current.settlementLines ?? [],
    tickets: current.tickets ?? [],
    ticketEvents: current.ticketEvents ?? [],
    sellers: mergeSellers(current.sellers, incoming.sellers, session),
  };
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const map = new Map(current.map((entry) => [entry.id, entry]));
  for (const entry of incoming) map.set(entry.id, entry);
  return [...map.values()];
}

function mergeSellers(current: Seller[], incoming: Seller[], session: SessionUser): Seller[] {
  const next = [...current];
  for (const person of incoming) {
    if (session.role !== "admin" && person.id !== session.sellerId) continue;
    const index = next.findIndex((entry) => entry.id === person.id);
    if (index >= 0) next[index] = { ...next[index], phone: person.phone, about: person.about, name: person.name || next[index].name };
    else next.push(person);
  }
  return next;
}
