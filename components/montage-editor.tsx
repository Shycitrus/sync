"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRODUCTS, osNumber } from "@/lib/catalog";
import { ALBUM_FORMATS, buildAlbum, rotatePhoto } from "@/lib/album-pdf";
import { contain, cover } from "@/lib/fit";
import { deleteMontagePhoto, loadMontagePhoto, loadStudentFile, saveMontagePhoto } from "@/lib/files";
import { printPixels, renderFotoTela } from "@/lib/fototela";
import { findGraduate, unitLabel } from "@/lib/lookup";
import { imagesFromStudentFile } from "@/lib/photo-sources";
import { DropboxPick } from "@/components/dropbox-pick";
import { DiplomaEditor } from "@/components/diploma-editor";
import { RevistaEditor } from "@/components/revista-editor";
import { useStore } from "@/lib/store";
import type { AlbumFormat, CanvasFit, CanvasFormat, ItemKind, Montage } from "@/lib/types";

function mountable(kind: string | undefined): kind is ItemKind {
  return kind === "album" || kind === "album_estojo" || kind === "revista" || kind === "diploma" || kind === "foto_tela";
}

function blankMontage(saleId: string, itemId: string, kind: ItemKind, title = ""): Montage {
  return {
    id: itemId,
    saleId,
    itemId,
    kind,
    title,
    photos: [],
    excluded: [],
    canvasFormat: "30x40",
    canvasFit: "recorte",
    canvasPhotoId: "",
    cropX: 0.5,
    cropY: 0.5,
    pages: [],
    useTemplates: false,
    templates: [],
    albumFormat: "305x235",
    albumFit: "achatar",
    published: false,
  };
}

function fileSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "formatura";
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

export function MontageEditor({ itemId }: { itemId: string }) {
  const { ready, state, updateMontage } = useStore();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  if (!ready || !state) return <Pending />;
  const job = state.sales.filter((sale) => sale.cancelled !== true).flatMap((sale) => sale.items.map((item) => ({ sale, item }))).find((entry) => entry.item.id === itemId);
  const stored = state.montages.find((entry) => entry.id === itemId || entry.itemId === itemId) ?? null;
  const kind = job && mountable(job.item.kind) ? job.item.kind : stored?.kind && mountable(stored.kind) ? stored.kind : null;
  if (!kind) return <p className="text-sm text-muted-foreground">Montagem não encontrada.</p>;
  const assembly: ItemKind = kind;
  const montage = stored ?? blankMontage(job?.sale.id ?? "", itemId, kind);
  const graduate = job ? findGraduate(state, job.sale.graduateId) : null;
  const album = kind === "album" || kind === "album_estojo";
  const canvas = kind === "foto_tela";
  const loose = !job;

  function commit(next: Montage) {
    const result = updateMontage({ ...next, kind: assembly, title: next.title ?? montage.title ?? "" });
    if (!result.ok) toast.error(result.message);
  }

  const heading = loose ? montage.title || PRODUCTS[kind].label : `${PRODUCTS[kind].label} · ${graduate?.name ?? "Formando"}`;
  const detail = loose ? "Montagem livre, sem contrato." : `${osNumber(job.sale.number, kind)} · ${unitLabel(graduate)}`;
  const nameField = loose ? (
    <Field label="Nome da montagem">
      <Input
        value={montage.title ?? ""}
        placeholder={PRODUCTS[kind].label}
        onChange={(event) => commit({ ...montage, title: event.target.value })}
        className="h-10 max-w-md bg-card"
      />
    </Field>
  ) : null;
  if (kind === "revista") {
    return (
      <div className="space-y-6">
        {nameField}
        <RevistaEditor montage={montage} graduate={graduate} title={heading} description={detail} commit={commit} />
      </div>
    );
  }
  if (kind === "diploma") {
    return (
      <div className="space-y-6">
        <DiplomaEditor
          montageId={montage.id}
          title={heading}
          description={detail}
          personName={montage.title ?? ""}
          onSaved={(person) => commit({ ...montage, title: person, published: true })}
        />
      </div>
    );
  }

  async function addFiles(list: File[]) {
    const images: File[] = [];
    for (const file of list) {
      if (file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name)) {
        images.push(file);
        continue;
      }
      if (file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip") {
        const found = await imagesFromStudentFile({ name: file.name, blob: file });
        for (const image of found) images.push(new File([image.blob], image.name, { type: image.blob.type || "image/jpeg" }));
      }
    }
    if (images.length === 0) {
      toast.error("Envie fotos em JPG, PNG ou WebP.");
      return;
    }
    const added = [];
    for (const file of images) {
      const id = crypto.randomUUID();
      await saveMontagePhoto(montage.id, id, file);
      added.push({ id, name: file.name.slice(0, 120) || "foto.jpg" });
    }
    commit({
      ...montage,
      photos: [...montage.photos, ...added],
      canvasPhotoId: montage.canvasPhotoId || added[0]?.id || "",
    });
  }

  async function importCadastro() {
    if (!graduate) return;
    setBusy("arquivo");
    try {
      const recorded = await loadStudentFile(graduate.id);
      if (!recorded) {
        toast.message("O nome do arquivo está no cadastro, mas o arquivo em si não está neste navegador. Envie as fotos aqui.");
        return;
      }
      const images = await imagesFromStudentFile(recorded);
      if (images.length === 0) {
        toast.error("O arquivo do cadastro não tem JPG, PNG ou WebP.");
        return;
      }
      await addFiles(images.map((image) => new File([image.blob], image.name, { type: image.blob.type || "image/jpeg" })));
    } catch {
      toast.error("Não foi possível ler o arquivo do cadastro.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      {nameField}
      <EditorBody
      montage={montage}
      urls={urls}
      setUrls={setUrls}
      busy={busy}
      setBusy={setBusy}
      album={album}
      canvas={canvas}
      graduateName={graduate?.name ?? ""}
      title={heading}
      description={detail}
      commit={commit}
      addFiles={addFiles}
      importCadastro={importCadastro}
      removePhoto={async (photoId) => {
        await deleteMontagePhoto(montage.id, photoId);
        const photos = montage.photos.filter((photo) => photo.id !== photoId);
        commit({
          ...montage,
          photos,
          excluded: montage.excluded.filter((id) => id !== photoId),
          canvasPhotoId: montage.canvasPhotoId === photoId ? photos[0]?.id ?? "" : montage.canvasPhotoId,
        });
      }}
    />
    </div>
  );
}

function EditorBody({
  montage,
  urls,
  setUrls,
  busy,
  setBusy,
  album,
  canvas,
  graduateName,
  title,
  description,
  commit,
  addFiles,
  importCadastro,
  removePhoto,
}: {
  montage: Montage;
  urls: Record<string, string>;
  setUrls: (urls: Record<string, string>) => void;
  busy: string;
  setBusy: (value: string) => void;
  album: boolean;
  canvas: boolean;
  graduateName: string;
  title: string;
  description: string;
  commit: (next: Montage) => void;
  addFiles: (files: File[]) => Promise<void>;
  importCadastro: () => Promise<void>;
  removePhoto: (photoId: string) => Promise<void>;
}) {
  const photoKey = montage.photos.map((photo) => photo.id).join("|");
  useEffect(() => {
    let cancel = false;
    const created: string[] = [];
    const photoIds = photoKey ? photoKey.split("|") : [];
    void (async () => {
      const next: Record<string, string> = {};
      for (const photoId of photoIds) {
        const blob = await loadMontagePhoto(montage.id, photoId);
        if (!blob || cancel) continue;
        const url = URL.createObjectURL(blob);
        created.push(url);
        next[photoId] = url;
      }
      if (!cancel) setUrls(next);
    })();
    return () => {
      cancel = true;
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [montage.id, photoKey, setUrls]);

  const included = montage.photos.filter((photo) => !montage.excluded.includes(photo.id));
  const outsideLabel = "Fora do álbum";
  const [link, setLink] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [anchor, setAnchor] = useState(-1);
  const shifting = useRef(false);

  async function importDropbox() {
    const url = link.trim();
    if (!url) {
      toast.error("Cole o link do Dropbox.");
      return;
    }
    setBusy("drop");
    try {
      const response = await fetch("/api/album-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Não foi possível ler o link do Dropbox.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const named = /filename="([^"]+)"/.exec(disposition)?.[1] || "dropbox";
      const type = response.headers.get("content-type") || blob.type;
      const file = new File([blob], named, { type });
      await addFiles([file]);
      setLink("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível ler o link do Dropbox.");
    } finally {
      setBusy("");
    }
  }

  async function rotatePicked() {
    const ids = picked.filter((id) => montage.photos.some((photo) => photo.id === id));
    if (ids.length === 0) {
      toast.error("Marque as fotos que devem girar.");
      return;
    }
    setBusy("girar");
    try {
      for (const id of ids) {
        const blob = await loadMontagePhoto(montage.id, id);
        if (!blob) throw new Error("Faltou uma foto marcada. Envie de novo.");
        await saveMontagePhoto(montage.id, id, await rotatePhoto(blob));
      }
      const next: Record<string, string> = {};
      for (const photo of montage.photos) {
        const blob = await loadMontagePhoto(montage.id, photo.id);
        if (!blob) continue;
        if (urls[photo.id]) URL.revokeObjectURL(urls[photo.id]);
        next[photo.id] = URL.createObjectURL(blob);
      }
      setUrls(next);
      toast.success(ids.length === 1 ? "Foto girada." : `${ids.length} fotos giradas.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível girar as fotos.");
    } finally {
      setBusy("");
    }
  }

  async function generateAlbum() {
    setBusy("album");
    try {
      const blobs: Blob[] = [];
      for (const photo of included) {
        const blob = await loadMontagePhoto(montage.id, photo.id);
        if (!blob) throw new Error(`Faltou a foto ${photo.name}. Envie de novo.`);
        blobs.push(blob);
      }
      const file = await buildAlbum(blobs, montage.albumFormat, montage.albumFit === "recortar" ? "recortar" : "achatar");
      const size = montage.albumFormat === "355x265" ? "35,5x26,5" : "30,5x23,5";
      download(file, `album-${fileSlug(graduateName || "formatura")}-${size}.pdf`);
      commit({ ...montage, published: true });
      toast.success("PDF do álbum gerado. Ele entra na produção para os operadores.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o álbum.");
    } finally {
      setBusy("");
    }
  }

  async function generateCanvas() {
    const photo = montage.photos.find((item) => item.id === montage.canvasPhotoId);
    if (!photo) {
      toast.error("Escolha a foto da tela.");
      return;
    }
    setBusy("tela");
    try {
      const blob = await loadMontagePhoto(montage.id, photo.id);
      if (!blob) throw new Error("Essa foto não está mais neste navegador. Envie de novo.");
      const file = await renderFotoTela(blob, montage.canvasFormat, montage.canvasFit, montage.cropX, montage.cropY);
      download(file, `fototela-${montage.canvasFormat}.jpg`);
      toast.success("Foto-tela gerada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar a foto-tela.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Montagem"
        title={title}
        description={description}
        actions={
          <Link href="/montagens" className={buttonVariants({ variant: "outline", className: "h-10 px-3" })}>
            Todas as montagens
          </Link>
        }
      />

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Fotos</h2>
        <div className="flex flex-wrap gap-2">
          <label className={buttonVariants({ variant: "outline", className: "h-10 cursor-pointer px-3" })}>
            Enviar fotos
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,.zip,application/zip"
              multiple
              className="sr-only"
              onChange={(event) => {
                const list = [...(event.target.files ?? [])];
                event.target.value = "";
                void addFiles(list);
              }}
            />
          </label>
          {graduateName ? (
            <Button type="button" variant="outline" disabled={busy === "arquivo"} onClick={() => void importCadastro()}>
              {busy === "arquivo" ? "Lendo arquivo…" : "Usar arquivo do cadastro"}
            </Button>
          ) : null}
        </div>
        {album ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="Link do Dropbox com as fotos"
              aria-label="Link do Dropbox com as fotos"
              className="h-10"
            />
            <Button type="button" variant="outline" className="h-10 shrink-0 px-3" disabled={busy === "drop"} onClick={() => void importDropbox()}>
              {busy === "drop" ? "Lendo link…" : "Trazer fotos"}
            </Button>
          </div>
        ) : null}
        {album ? (
          <DropboxPick
            mode="photos"
            disabled={busy === "drop"}
            onPhotos={(file) => {
              void addFiles([file]);
            }}
          />
        ) : null}
        {album && montage.photos.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={busy === "girar"} onClick={() => void rotatePicked()}>
              {busy === "girar" ? "Girando…" : "Girar selecionadas"}
            </Button>
            <span className="text-xs text-muted-foreground">Marque as fotos e gire no sentido anti-horário. Shift marca da primeira à última.</span>
          </div>
        ) : null}
        {montage.photos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma foto ainda. Um arquivo basta no cadastro; aqui entram as imagens da montagem.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {montage.photos.map((photo, index) => {
              const excluded = montage.excluded.includes(photo.id);
              return (
                <li key={photo.id} className="rounded-lg p-3 ring-1 ring-foreground/10">
                  {urls[photo.id] ? (
                    // Blob preview stays in this browser. next/image does not load object URLs.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urls[photo.id]} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />
                  ) : (
                    <div className="aspect-[4/3] rounded-md bg-muted" />
                  )}
                  <p className="mt-2 truncate text-sm">{photo.name}</p>
                  {excluded ? <p className="text-xs text-muted-foreground">{outsideLabel}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {album ? (
                      <label
                        className="flex items-center gap-1.5 text-xs"
                        onMouseDown={(event) => {
                          shifting.current = event.shiftKey;
                          if (!event.shiftKey || anchor < 0) {
                            setAnchor(index);
                            return;
                          }
                          const start = Math.min(anchor, index);
                          const end = Math.max(anchor, index);
                          setPicked(montage.photos.slice(start, end + 1).map((item) => item.id));
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={picked.includes(photo.id)}
                          onChange={(event) => {
                            if (shifting.current && anchor >= 0) {
                              const start = Math.min(anchor, index);
                              const end = Math.max(anchor, index);
                              setPicked(montage.photos.slice(start, end + 1).map((item) => item.id));
                              return;
                            }
                            setPicked((current) =>
                              event.target.checked ? [...current, photo.id] : current.filter((id) => id !== photo.id),
                            );
                          }}
                        />
                        Selecionar
                      </label>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={index === 0}
                      onClick={() => {
                        const photos = [...montage.photos];
                        const previous = photos[index - 1];
                        const current = photos[index];
                        if (!previous || !current) return;
                        photos[index - 1] = current;
                        photos[index] = previous;
                        commit({ ...montage, photos });
                      }}
                    >
                      Subir
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={index === montage.photos.length - 1}
                      onClick={() => {
                        const photos = [...montage.photos];
                        const next = photos[index + 1];
                        const current = photos[index];
                        if (!next || !current) return;
                        photos[index + 1] = current;
                        photos[index] = next;
                        commit({ ...montage, photos });
                      }}
                    >
                      Descer
                    </Button>
                    {album ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={excluded ? "secondary" : "outline"}
                        onClick={() =>
                          commit({
                            ...montage,
                            excluded: excluded
                              ? montage.excluded.filter((id) => id !== photo.id)
                              : [...montage.excluded, photo.id],
                          })
                        }
                      >
                        {excluded ? "Incluir" : "Excluir"}
                      </Button>
                    ) : null}
                    {canvas ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={montage.canvasPhotoId === photo.id ? "secondary" : "outline"}
                        onClick={() => commit({ ...montage, canvasPhotoId: photo.id })}
                      >
                        {montage.canvasPhotoId === photo.id ? "Foto da tela" : "Usar na tela"}
                      </Button>
                    ) : null}
                    <Button type="button" size="sm" variant="outline" onClick={() => void removePhoto(photo.id)}>
                      Apagar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {album ? (
        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">PDF do álbum</h2>
          <p className="text-sm text-muted-foreground">
            Cada foto do álbum vira uma página no tamanho final. Achatar estica a foto inteira nessa medida. Recortar
            preenche a página e corta o que sobra.
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ALBUM_FORMATS) as AlbumFormat[]).map((format) => (
              <Button
                key={format}
                type="button"
                variant={montage.albumFormat === format ? "default" : "outline"}
                onClick={() => commit({ ...montage, albumFormat: format })}
              >
                {ALBUM_FORMATS[format].label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["achatar", "Achatar no tamanho"],
                ["recortar", "Recortar no tamanho"],
              ] as const
            ).map(([fit, label]) => (
              <Button
                key={fit}
                type="button"
                variant={(montage.albumFit ?? "achatar") === fit ? "default" : "outline"}
                onClick={() => commit({ ...montage, albumFit: fit })}
              >
                {label}
              </Button>
            ))}
          </div>
          <p className="text-sm">
            {included.length === 0
              ? "Nenhuma foto incluída."
              : `${included.length} foto${included.length > 1 ? "s" : ""} no PDF`}
            {montage.excluded.length > 0 ? ` · ${montage.excluded.length} excluída${montage.excluded.length > 1 ? "s" : ""}` : ""}
            {montage.published ? " · publicado na produção" : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={included.length === 0 || busy === "album"} onClick={() => void generateAlbum()}>
              {busy === "album" ? "Montando…" : "Gerar PDF do álbum"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={included.length === 0 || montage.published === true}
              onClick={() => {
                commit({ ...montage, published: true });
                toast.success("Álbum publicado. Os operadores veem ele em Produção.");
              }}
            >
              {montage.published ? "Na produção" : "Publicar na produção"}
            </Button>
          </div>
        </section>
      ) : null}

      {canvas ? (
        <CanvasSection montage={montage} url={urls[montage.canvasPhotoId] ?? ""} busy={busy === "tela"} commit={commit} onGenerate={() => void generateCanvas()} />
      ) : null}
    </div>
  );
}

function CanvasSection({
  montage,
  url,
  busy,
  commit,
  onGenerate,
}: {
  montage: Montage;
  url: string;
  busy: boolean;
  commit: (next: Montage) => void;
  onGenerate: () => void;
}) {
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    cropX: number;
    cropY: number;
    latestX: number;
    latestY: number;
  } | null>(null);
  const [crop, setCrop] = useState({ x: montage.cropX, y: montage.cropY });

  useEffect(() => {
    const node = preview.current;
    if (!node || !url) return;
    let cancel = false;
    const image = new Image();
    image.onload = () => {
      if (cancel) return;
      const full = printPixels(montage.canvasFormat);
      const scale = 420 / Math.max(full.width, full.height);
      node.width = Math.round(full.width * scale);
      node.height = Math.round(full.height * scale);
      const context = node.getContext("2d");
      if (!context) return;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, node.width, node.height);
      const placed =
        montage.canvasFit === "recorte"
          ? cover(image.width, image.height, node.width, node.height, crop.x, crop.y)
          : contain(image.width, image.height, node.width, node.height);
      context.drawImage(image, placed.x, placed.y, placed.w, placed.h);
    };
    image.src = url;
    return () => {
      cancel = true;
    };
  }, [url, montage.canvasFormat, montage.canvasFit, crop.x, crop.y]);

  function setFormat(canvasFormat: CanvasFormat) {
    commit({ ...montage, canvasFormat });
  }
  function setFit(canvasFit: CanvasFit) {
    commit({ ...montage, canvasFit });
  }

  return (
    <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h2 className="text-sm font-medium">Foto para fototela</h2>
      <p className="text-sm text-muted-foreground">
        A foto escolhida vira 30×40 cm ou 40×30 cm. Recorte preenche a tela e pode ser arrastado. Escala mostra a foto inteira, com margem branca.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={montage.canvasFormat === "30x40" ? "default" : "outline"} onClick={() => setFormat("30x40")}>
          30×40
        </Button>
        <Button type="button" variant={montage.canvasFormat === "40x30" ? "default" : "outline"} onClick={() => setFormat("40x30")}>
          40×30
        </Button>
        <Button type="button" variant={montage.canvasFit === "recorte" ? "default" : "outline"} onClick={() => setFit("recorte")}>
          Recorte
        </Button>
        <Button type="button" variant={montage.canvasFit === "escala" ? "default" : "outline"} onClick={() => setFit("escala")}>
          Escala
        </Button>
      </div>
      <Field label="Prévia" hint={montage.canvasFit === "recorte" ? "Arraste para escolher o recorte." : "A foto inteira cabe na tela."}>
        {url ? (
          <canvas
            ref={preview}
            aria-label="Prévia da foto-tela"
            className="max-w-full touch-none rounded-md bg-white ring-1 ring-foreground/10"
            style={{ cursor: montage.canvasFit === "recorte" ? "grab" : "default" }}
            onPointerDown={(event) => {
              if (montage.canvasFit !== "recorte") return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                x: event.clientX,
                y: event.clientY,
                cropX: crop.x,
                cropY: crop.y,
                latestX: crop.x,
                latestY: crop.y,
              };
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              const rect = event.currentTarget.getBoundingClientRect();
              if (!start || rect.width === 0 || rect.height === 0) return;
              const x = Math.min(1, Math.max(0, start.cropX - (event.clientX - start.x) / rect.width));
              const y = Math.min(1, Math.max(0, start.cropY - (event.clientY - start.y) / rect.height));
              start.latestX = x;
              start.latestY = y;
              setCrop({ x, y });
            }}
            onPointerUp={() => {
              const start = drag.current;
              drag.current = null;
              if (!start) return;
              commit({ ...montage, cropX: start.latestX, cropY: start.latestY });
            }}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Escolha uma foto para ver a tela.</p>
        )}
      </Field>
      <Button type="button" disabled={!url || busy} onClick={onGenerate}>
        {busy ? "Montando…" : "Gerar foto-tela"}
      </Button>
    </section>
  );
}
