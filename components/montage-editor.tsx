"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { PRODUCTS, osNumber } from "@/lib/catalog";
import { buildBooklet } from "@/lib/booklet";
import { padToSignature } from "@/lib/fit";
import { contain, cover } from "@/lib/fit";
import { deleteMontagePhoto, loadMontagePhoto, loadStudentFile, saveMontagePhoto } from "@/lib/files";
import { printPixels, renderFotoTela } from "@/lib/fototela";
import { findGraduate } from "@/lib/lookup";
import { imagesFromStudentFile } from "@/lib/photo-sources";
import { DiplomaEditor } from "@/components/diploma-editor";
import { RevistaEditor } from "@/components/revista-editor";
import { useStore } from "@/lib/store";
import type { CanvasFit, CanvasFormat, Montage } from "@/lib/types";

function blankMontage(saleId: string, itemId: string): Montage {
  return {
    id: itemId,
    saleId,
    itemId,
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
  };
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function MontageEditor({ itemId }: { itemId: string }) {
  const { ready, state, viewerId, updateMontage } = useStore();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  if (!ready || !state) return <Pending />;
  const job = state.sales.flatMap((sale) => sale.items.map((item) => ({ sale, item }))).find((entry) => entry.item.id === itemId);
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (!job) return <p className="text-sm text-muted-foreground">Montagem não encontrada.</p>;
  if (viewer?.role === "vendedor" && job.sale.sellerId !== viewer.id) {
    return <p className="text-sm text-muted-foreground">Essa montagem é de outro vendedor.</p>;
  }
  const stored = state.montages.find((entry) => entry.itemId === itemId) ?? null;
  const montage = stored ?? blankMontage(job.sale.id, job.item.id);
  const graduate = findGraduate(state, job.sale.graduateId);
  const booklet = job.item.kind === "album" || job.item.kind === "album_estojo";
  const canvas = job.item.kind === "foto_tela";

  function commit(next: Montage) {
    const result = updateMontage(next);
    if (!result.ok) toast.error(result.message);
  }

  const heading = `${PRODUCTS[job.item.kind].label} · ${graduate?.name ?? "Formando"}`;
  const detail = `${osNumber(job.sale.number, job.item.kind)} · ${graduate?.institution || "Escola"}`;
  if (job.item.kind === "revista") {
    return <RevistaEditor montage={montage} graduate={graduate} title={heading} description={detail} commit={commit} />;
  }
  if (job.item.kind === "diploma") {
    return <DiplomaEditor montage={montage} graduate={graduate} title={heading} description={detail} commit={commit} />;
  }

  async function addFiles(list: File[]) {
    const images = list.filter((file) => file.type.startsWith("image/"));
    if (images.length === 0) {
      toast.error("Envie fotos em JPG, PNG ou WebP.");
      return;
    }
    const room = 60 - montage.photos.length;
    if (room <= 0) {
      toast.error("A montagem aceita até 60 fotos.");
      return;
    }
    const slice = images.slice(0, room);
    const added = [];
    for (const file of slice) {
      const id = crypto.randomUUID();
      await saveMontagePhoto(montage.id, id, file);
      added.push({ id, name: file.name.slice(0, 120) || "foto.jpg" });
    }
    commit({
      ...montage,
      photos: [...montage.photos, ...added],
      canvasPhotoId: montage.canvasPhotoId || added[0]?.id || "",
    });
    if (images.length > room) toast.message("Entraram só as primeiras fotos. O limite é 60.");
  }

  async function importCadastro() {
    if (!graduate) return;
    setBusy("arquivo");
    try {
      const recorded = await loadStudentFile(graduate.id);
      if (!recorded) {
        toast.message("O exemplo só tem o nome do arquivo. Envie as fotos aqui, ou um ZIP de imagens no cadastro.");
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
    <EditorBody
      montage={montage}
      urls={urls}
      setUrls={setUrls}
      busy={busy}
      setBusy={setBusy}
      booklet={booklet}
      canvas={canvas}
      title={`${PRODUCTS[job.item.kind].label} · ${graduate?.name ?? "Formando"}`}
      description={`${osNumber(job.sale.number, job.item.kind)} · ${graduate?.institution || "Escola"}`}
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
  );
}

function EditorBody({
  montage,
  urls,
  setUrls,
  busy,
  setBusy,
  booklet,
  canvas,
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
  booklet: boolean;
  canvas: boolean;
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
  const pages = padToSignature(included.length);
  const outsideLabel = "Fora do álbum";

  async function generateBooklet() {
    setBusy("booklet");
    try {
      const blobs: Blob[] = [];
      for (const photo of included) {
        const blob = await loadMontagePhoto(montage.id, photo.id);
        if (!blob) throw new Error(`Faltou a foto ${photo.name}. Envie de novo.`);
        blobs.push(blob);
      }
      const file = await buildBooklet(blobs);
      download(file, `${title.split(" · ")[0]?.toLowerCase().replace(/\s+/g, "-") || "booklet"}-saddle-stitch.pdf`);
      toast.success("Booklet saddle stitch gerado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o booklet.");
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
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(event) => {
                const list = [...(event.target.files ?? [])];
                event.target.value = "";
                void addFiles(list);
              }}
            />
          </label>
          <Button type="button" variant="outline" disabled={busy === "arquivo"} onClick={() => void importCadastro()}>
            {busy === "arquivo" ? "Lendo arquivo…" : "Usar arquivo do cadastro"}
          </Button>
        </div>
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
                    {booklet ? (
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

      {booklet ? (
        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">Booklet saddle stitch</h2>
          <p className="text-sm text-muted-foreground">
            A foto excluída fica de fora. As outras entram em ordem, com página em branco até fechar o caderno de 4 em 4. Cada lâmina sai em paisagem, duas páginas lado a lado, na ordem do grampo no meio.
          </p>
          <p className="text-sm">
            {included.length === 0
              ? "Nenhuma foto incluída."
              : `${included.length} foto${included.length > 1 ? "s" : ""} · ${pages} páginas · ${pages / 4} folha${pages / 4 > 1 ? "s" : ""}`}
            {montage.excluded.length > 0 ? ` · ${montage.excluded.length} excluída${montage.excluded.length > 1 ? "s" : ""}` : ""}
          </p>
          <Button type="button" disabled={included.length === 0 || busy === "booklet"} onClick={() => void generateBooklet()}>
            {busy === "booklet" ? "Montando…" : "Gerar booklet saddle stitch"}
          </Button>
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
