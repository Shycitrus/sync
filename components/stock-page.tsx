"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/format";
import { findGraduate, findSale, findSeller, unitLabel } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { AlbumRecord } from "@/lib/types";

export function StockPage() {
  const { ready, state, viewerId, refreshOperation } = useStore();
  const [unitId, setUnitId] = useState("");
  const [graduateId, setGraduateId] = useState("");
  const [number, setNumber] = useState("");
  const [photoCount, setPhotoCount] = useState("");
  const [className, setClassName] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;

  const albums = useMemo(() => state?.albums ?? [], [state]);
  const found = useMemo(() => {
    const text = query.trim().toLocaleLowerCase("pt-BR");
    if (!text || !state) return albums;
    return albums.filter((album) => {
      const graduate = findGraduate(state, album.graduateId);
      const sale = album.saleId ? findSale(state, album.saleId) : null;
      const hay = `${album.number} ${graduate?.name ?? ""} ${graduate?.institution ?? ""} ${sale?.number ?? ""}`.toLocaleLowerCase("pt-BR");
      return hay.includes(text);
    });
  }, [albums, query, state]);

  if (!ready || !state) return <Pending />;
  if (!viewer || (viewer.role !== "admin" && viewer.role !== "operador")) {
    return <PageHeader title="Estoque" description="O estoque fica com admin e operador." />;
  }

  const units = state.units ?? [];
  const unit = units.find((entry) => entry.id === unitId) ?? units[0] ?? null;
  const people = unit
    ? state.graduates.filter((graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn)
    : [];
  const graduateValue = people.some((person) => person.id === graduateId) ? graduateId : people[0]?.id ?? "";
  const representatives = state.sellers.filter((person) => person.role === "vendedor" || person.role === "admin");
  const representative = representatives.some((person) => person.id === sellerId) ? sellerId : representatives[0]?.id ?? "";
  const inStock = albums.filter((album) => album.status === "estoque");
  const batches = state.stockBatches ?? [];
  const movements = [...(state.stockMovements ?? [])].reverse();

  async function post(path: string, body: object) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      setError(data?.error || "Não foi possível guardar o estoque.");
      return false;
    }
    await refreshOperation();
    setError("");
    return true;
  }

  async function saveAlbum() {
    if (!unit || !graduateValue) {
      setError("Escolha a unidade e o formando.");
      return;
    }
    const photos = Number(photoCount);
    const ok = await post("/api/stock/albums", {
      unitId: unit.id,
      graduateId: graduateValue,
      number,
      photoCount: photos,
      className,
    });
    if (!ok) return;
    setNumber("");
    setPhotoCount("");
    setClassName("");
    toast.success("Álbum no estoque.");
  }

  async function saveBatch() {
    const ok = await post("/api/stock/batches", { sellerId: representative, albumIds: picked, note });
    if (!ok) return;
    setPicked([]);
    setNote("");
    toast.success("Lote de saída registrado.");
  }

  async function giveBack(batchId: string) {
    const ok = await post("/api/stock/return", { batchId });
    if (!ok) return;
    toast.success("Álbuns devolvidos ao estoque.");
  }

  function albumLine(album: AlbumRecord) {
    const graduate = findGraduate(state!, album.graduateId);
    const sale = album.saleId ? findSale(state!, album.saleId) : null;
    return (
      <li key={album.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="font-medium">
          Álbum {album.number} · {graduate?.name ?? "Formando"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {unitLabel(graduate)} · {album.photoCount} foto{album.photoCount === 1 ? "" : "s"}
          {album.className ? ` · turma ${album.className}` : ""}
        </p>
        <p className="mt-1 text-sm">
          {album.status === "estoque" ? "No estoque" : "Em lote de saída"}
          {sale ? ` · contrato ${sale.number}` : " · sem contrato"}
        </p>
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Estoque"
        title="Álbuns"
        description="Cada álbum tem número e fotos, e fica ligado à unidade e ao formando. O lote de saída não leva o mesmo álbum duas vezes."
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <form
        className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void saveAlbum();
        }}
      >
        <Field label="Unidade">
          <Choice
            label="Unidade"
            value={unit?.id ?? ""}
            onValueChange={(value) => {
              setUnitId(value);
              setGraduateId("");
            }}
            options={units.map((entry) => ({ value: entry.id, label: `${entry.school} · ${formatDay(entry.ceremonyOn)}` }))}
          />
        </Field>
        <Field label="Formando">
          <Choice
            label="Formando"
            value={graduateValue}
            onValueChange={setGraduateId}
            options={people.map((person) => ({ value: person.id, label: person.name }))}
          />
        </Field>
        <Field label="Número do álbum">
          <Input value={number} onChange={(event) => setNumber(event.target.value)} className="h-10" />
        </Field>
        <Field label="Fotos">
          <Input inputMode="numeric" value={photoCount} onChange={(event) => setPhotoCount(event.target.value)} className="h-10" />
        </Field>
        <Field label="Turma">
          <Input value={className} onChange={(event) => setClassName(event.target.value)} className="h-10" />
        </Field>
        <div className="flex items-end">
          <Button type="submit" className="h-10 px-3">
            Cadastrar álbum
          </Button>
        </div>
      </form>

      <form
        className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
        onSubmit={(event) => {
          event.preventDefault();
          void saveBatch();
        }}
      >
        <h2 className="text-sm font-medium">Lote de saída</h2>
        <Field label="Representante">
          <Choice
            label="Representante"
            value={representative}
            onValueChange={setSellerId}
            options={representatives.map((person) => ({ value: person.id, label: person.name }))}
          />
        </Field>
        {inStock.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum álbum no estoque.</p> : null}
        <ul className="space-y-2">
          {inStock.map((album) => {
            const graduate = findGraduate(state, album.graduateId);
            return (
              <li key={album.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={picked.includes(album.id)}
                    onChange={(event) =>
                      setPicked((current) => (event.target.checked ? [...current, album.id] : current.filter((id) => id !== album.id)))
                    }
                  />
                  Álbum {album.number} · {graduate?.name ?? "Formando"}
                </label>
              </li>
            );
          })}
        </ul>
        <Field label="Observação">
          <Input value={note} onChange={(event) => setNote(event.target.value)} className="h-10" />
        </Field>
        <Button type="submit" className="h-10 px-3">
          Registrar saída
        </Button>
      </form>

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Número, formando, escola ou contrato" className="h-10" />
      </Field>
      {found.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum álbum encontrado.</p> : <ul className="space-y-3">{found.map(albumLine)}</ul>}

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Lotes</h2>
        {batches.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum lote ainda.</p> : null}
        <ul className="space-y-3">
          {batches.map((batch) => {
            const seller = findSeller(state, batch.sellerId);
            return (
              <li key={batch.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                <p className="font-medium">
                  {batch.number} · {seller?.name ?? "Representante"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDay(batch.createdOn)} · {batch.status === "ativo" ? "Ativo" : "Devolvido"} · {batch.albumIds.length} álbum
                  {batch.albumIds.length === 1 ? "" : "s"}
                </p>
                {batch.status === "ativo" ? (
                  <Button type="button" variant="outline" className="mt-3 h-10 px-3" onClick={() => void giveBack(batch.id)}>
                    Devolver ao estoque
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Histórico</h2>
        {movements.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma saída ou devolução ainda.</p> : null}
        <ul className="space-y-2 text-sm">
          {movements.map((movement) => {
            const album = albums.find((entry) => entry.id === movement.albumId);
            const batch = batches.find((entry) => entry.id === movement.batchId);
            const actor = findSeller(state, movement.actorId);
            return (
              <li key={movement.id}>
                {formatDay(movement.on)} · {movement.kind === "saida" ? "Saída" : "Devolução"} · álbum {album?.number ?? "—"} · lote{" "}
                {batch?.number ?? "—"} · {actor?.name ?? "—"}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
