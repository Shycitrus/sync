import "server-only";

import { randomUUID } from "node:crypto";
import { isAlbum } from "@/lib/album";
import { todayStamp } from "@/lib/dates";
import { readOperation } from "@/lib/server/operation";
import { sql, transaction } from "@/lib/server/db";
import type { SessionUser } from "@/lib/server/session";
import type { AlbumRecord, StockBatch, StockMovement } from "@/lib/types";
import { cleanText } from "@/lib/validate";

function canEdit(session: SessionUser): boolean {
  return session.role === "admin" || session.role === "operador";
}

function soldSaleId(state: NonNullable<Awaited<ReturnType<typeof readOperation>>>, graduateId: string): string {
  return (
    state.sales.find(
      (sale) => sale.graduateId === graduateId && sale.cancelled !== true && sale.items.some((item) => isAlbum(item.kind)),
    )?.id ?? ""
  );
}

async function saveAlbum(album: AlbumRecord) {
  await sql(
    `insert into albums (id, unit_id, graduate_id, number, payload) values ($1, $2, $3, $4, $5)
     on conflict (id) do update set unit_id = excluded.unit_id, graduate_id = excluded.graduate_id, number = excluded.number, payload = excluded.payload`,
    [album.id, album.unitId, album.graduateId, album.number, JSON.stringify(album)],
  );
}

export async function createAlbum(
  session: SessionUser,
  input: { unitId: string; graduateId: string; number: string; photoCount: number; className: string },
): Promise<{ ok: true; album: AlbumRecord } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e operador cadastram álbum." };
  const state = await readOperation();
  if (!state) return { ok: false, message: "A operação ainda não está no servidor." };
  const unit = (state.units ?? []).find((entry) => entry.id === input.unitId);
  if (!unit) return { ok: false, message: "Escolha a unidade do álbum." };
  const graduate = state.graduates.find((person) => person.id === input.graduateId);
  if (!graduate || graduate.institution !== unit.school || graduate.ceremonyOn !== unit.ceremonyOn) {
    return { ok: false, message: "O formando precisa ser desta unidade." };
  }
  const number = input.number.trim().replace(/\s+/g, " ").slice(0, 40);
  if (number.length < 1) return { ok: false, message: "Informe o número do álbum." };
  if ((state.albums ?? []).some((album) => album.number.toLocaleLowerCase("pt-BR") === number.toLocaleLowerCase("pt-BR"))) {
    return { ok: false, message: "Já existe um álbum com esse número." };
  }
  if (!Number.isInteger(input.photoCount) || input.photoCount < 0 || input.photoCount > 9999) {
    return { ok: false, message: "A quantidade de fotos vai de 0 a 9999." };
  }
  const album: AlbumRecord = {
    id: randomUUID(),
    unitId: unit.id,
    graduateId: graduate.id,
    number,
    photoCount: input.photoCount,
    className: cleanText(input.className || graduate.className, 40),
    saleId: soldSaleId(state, graduate.id),
    status: "estoque",
  };
  try {
    await saveAlbum(album);
  } catch {
    return { ok: false, message: "Já existe um álbum com esse número." };
  }
  return { ok: true, album };
}

export async function createBatch(
  session: SessionUser,
  input: { sellerId: string; albumIds: string[]; note: string },
): Promise<{ ok: true; batch: StockBatch } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e operador registram lote de saída." };
  const state = await readOperation();
  if (!state) return { ok: false, message: "A operação ainda não está no servidor." };
  const seller = state.sellers.find((person) => person.id === input.sellerId);
  if (!seller || (seller.role !== "vendedor" && seller.role !== "admin")) {
    return { ok: false, message: "Escolha o representante do lote." };
  }
  const ids = [...new Set(input.albumIds.filter(Boolean))];
  if (ids.length === 0) return { ok: false, message: "Marque ao menos um álbum." };
  const albums = state.albums ?? [];
  const active = new Set((state.stockBatches ?? []).filter((batch) => batch.status === "ativo").flatMap((batch) => batch.albumIds));
  const picked: AlbumRecord[] = [];
  for (const id of ids) {
    const album = albums.find((entry) => entry.id === id);
    if (!album) return { ok: false, message: "Um álbum do lote não foi encontrado." };
    if (album.status !== "estoque" || active.has(album.id)) {
      return { ok: false, message: `O álbum ${album.number} já está em um lote ativo.` };
    }
    picked.push(album);
  }
  const created = await transaction(async (query) => {
    const activeRows = await query<{ payload: string }>("select payload from stock_batches where status = 'ativo'");
    const active = new Set(
      activeRows.flatMap((row) => {
        try {
          return (JSON.parse(row.payload) as StockBatch).albumIds ?? [];
        } catch {
          return [];
        }
      }),
    );
    const currentAlbums: AlbumRecord[] = [];
    for (const album of picked) {
      const rows = await query<{ payload: string }>("select payload from albums where id = $1", [album.id]);
      const current = rows[0] ? (JSON.parse(rows[0].payload) as AlbumRecord) : null;
      if (!current || current.status !== "estoque" || active.has(album.id)) {
        return { ok: false as const, message: `O álbum ${album.number} já está em um lote ativo.` };
      }
      currentAlbums.push(current);
    }
    const countRows = await query<{ n: string | number }>("select count(*)::int as n from stock_batches");
    const seq = Number(countRows[0]?.n ?? 0) + 1;
    const batch: StockBatch = {
      id: randomUUID(),
      number: `LT-${1000 + seq}`,
      sellerId: seller.id,
      createdOn: todayStamp(),
      status: "ativo",
      albumIds: currentAlbums.map((album) => album.id),
      note: cleanText(input.note, 200),
    };
    await query("insert into stock_batches (id, number, seller_id, status, payload) values ($1, $2, $3, $4, $5)", [
      batch.id,
      batch.number,
      batch.sellerId,
      batch.status,
      JSON.stringify(batch),
    ]);
    for (const album of currentAlbums) {
      const next = { ...album, status: "saida" as const, saleId: soldSaleId(state, album.graduateId) };
      await query("update albums set payload = $1 where id = $2", [JSON.stringify(next), album.id]);
      const movement: StockMovement = {
        id: randomUUID(),
        albumId: album.id,
        batchId: batch.id,
        kind: "saida",
        on: batch.createdOn,
        actorId: session.sellerId,
        note: batch.note,
      };
      await query("insert into stock_movements (id, album_id, batch_id, payload) values ($1, $2, $3, $4)", [
        movement.id,
        movement.albumId,
        movement.batchId,
        JSON.stringify(movement),
      ]);
    }
    return { ok: true as const, batch };
  });
  return created;
}

export async function returnBatch(
  session: SessionUser,
  batchId: string,
): Promise<{ ok: true; batch: StockBatch } | { ok: false; message: string }> {
  if (!canEdit(session)) return { ok: false, message: "Só admin e operador registram devolução." };
  const state = await readOperation();
  if (!state) return { ok: false, message: "A operação ainda não está no servidor." };
  return transaction(async (query) => {
    const rows = await query<{ payload: string; status: string }>("select payload, status from stock_batches where id = $1", [batchId]);
    if (!rows[0]) return { ok: false as const, message: "Lote não encontrado." };
    const batch = JSON.parse(rows[0].payload) as StockBatch;
    if (rows[0].status !== "ativo" || batch.status !== "ativo") return { ok: false as const, message: "Esse lote já foi devolvido." };
    const today = todayStamp();
    for (const albumId of batch.albumIds) {
      const albumRows = await query<{ payload: string }>("select payload from albums where id = $1", [albumId]);
      if (!albumRows[0]) continue;
      const album = JSON.parse(albumRows[0].payload) as AlbumRecord;
      const nextAlbum = { ...album, status: "estoque" as const, saleId: soldSaleId(state, album.graduateId) };
      await query("update albums set payload = $1 where id = $2", [JSON.stringify(nextAlbum), album.id]);
      const movement: StockMovement = {
        id: randomUUID(),
        albumId: album.id,
        batchId: batch.id,
        kind: "devolucao",
        on: today,
        actorId: session.sellerId,
        note: "",
      };
      await query("insert into stock_movements (id, album_id, batch_id, payload) values ($1, $2, $3, $4)", [
        movement.id,
        movement.albumId,
        movement.batchId,
        JSON.stringify(movement),
      ]);
    }
    const next = { ...batch, status: "devolvido" as const };
    await query("update stock_batches set status = $1, payload = $2 where id = $3", [next.status, JSON.stringify(next), next.id]);
    return { ok: true as const, batch: next };
  });
}
