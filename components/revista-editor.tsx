"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/bits";
import { Flipbook } from "@/components/flipbook";
import { Button, buttonVariants } from "@/components/ui/button";
import { imposeBooklet } from "@/lib/booklet";
import { buildTemplatedRevista, templatesFromZip } from "@/lib/compose";
import { deleteMontagePhoto, loadMontagePhoto, loadMontageTemplate, saveMontagePhoto, saveMontageTemplate } from "@/lib/files";
import { coverDraft } from "@/lib/magazine";
import { buildRevista } from "@/lib/revista";
import type { Graduate, MagazinePage, Montage } from "@/lib/types";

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

function fileSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "revista";
}

export function RevistaEditor({
  montage,
  graduate,
  title,
  description,
  commit,
}: {
  montage: Montage;
  graduate: Graduate | null;
  title: string;
  description: string;
  commit: (next: Montage) => void;
}) {
  const stored = montage.pages.length > 0 ? montage.pages : [coverDraft(graduate)];
  const pages = stored.filter((page) => page.kind !== "texto");
  const photoKey = pages
    .filter((page) => page.kind === "foto")
    .map((page) => page.photoId)
    .join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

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
  }, [montage.id, photoKey]);

  function save(nextPages: MagazinePage[], photos = montage.photos) {
    commit({ ...montage, pages: nextPages, photos });
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    const next = [...pages];
    const current = next[index];
    const other = next[target];
    if (!current || !other) return;
    next[index] = other;
    next[target] = current;
    save(next);
  }

  async function remove(page: MagazinePage) {
    const next = pages.filter((item) => item.id !== page.id);
    if (page.kind === "foto") {
      await deleteMontagePhoto(montage.id, page.photoId);
      save(
        next,
        montage.photos.filter((photo) => photo.id !== page.photoId),
      );
      return;
    }
    save(next);
  }

  async function addPhotos(list: File[]) {
    const images = list.filter((file) => file.type.startsWith("image/"));
    if (images.length === 0) {
      toast.error("Envie fotos em JPG, PNG ou WebP.");
      return;
    }
    const addedPages: MagazinePage[] = [];
    const addedPhotos = [];
    for (const file of images) {
      const id = crypto.randomUUID();
      await saveMontagePhoto(montage.id, id, file);
      addedPhotos.push({ id, name: file.name.slice(0, 120) || "foto.jpg" });
      addedPages.push({ id: crypto.randomUUID(), kind: "foto", photoId: id, caption: "" });
    }
    save([...pages, ...addedPages], [...montage.photos, ...addedPhotos]);
  }

  async function generate(booklet: boolean) {
    setBusy(booklet ? "booklet" : "revista");
    try {
      const file = montage.useTemplates
        ? await (async () => {
            if (montage.templates.length === 0) throw new Error("Envie o ZIP com os templates.");
            const photos: Blob[] = [];
            for (const page of pages) {
              if (page.kind !== "foto") continue;
              const blob = await loadMontagePhoto(montage.id, page.photoId);
              if (!blob) throw new Error("Faltou uma foto da revista. Envie de novo.");
              photos.push(blob);
            }
            const templates = [];
            for (const template of montage.templates) {
              const blob = await loadMontageTemplate(montage.id, template.id);
              if (!blob) throw new Error(`Faltou o template ${template.name}. Envie o ZIP de novo.`);
              templates.push({ template, blob });
            }
            return buildTemplatedRevista(templates, photos);
          })()
        : await buildRevista(pages, (photoId) => loadMontagePhoto(montage.id, photoId));
      const output = booklet ? await imposeBooklet(await file.arrayBuffer()) : file;
      download(output, `revista-${booklet ? "booklet-" : ""}${fileSlug(graduate?.name || "formatura")}.pdf`);
      toast.success(booklet ? "Booklet da revista gerado." : montage.useTemplates ? "Revista diagramada nos templates." : "Revista gerada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar a revista.");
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

      <Flipbook pages={pages} urls={urls} onFiles={(files) => void addPhotos(files)} />

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Diagramação</h2>
        <p className="text-sm text-muted-foreground">
          Com os templates ligados, as fotos entram no espaço em branco de cada página do ZIP. Desligado, a revista segue em capa e fotos.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={montage.useTemplates ? "outline" : "default"} onClick={() => commit({ ...montage, useTemplates: false })}>
            Sem template
          </Button>
          <Button type="button" variant={montage.useTemplates ? "default" : "outline"} onClick={() => commit({ ...montage, useTemplates: true })}>
            Usar templates
          </Button>
        </div>
        {montage.useTemplates ? (
          <div className="space-y-3">
            <label className={buttonVariants({ variant: "outline", className: "h-10 cursor-pointer px-3" })}>
              Enviar ZIP de templates
              <input
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  void (async () => {
                    setBusy("zip");
                    try {
                      const found = await templatesFromZip(file);
                      const templates = [];
                      for (const item of found) {
                        const id = crypto.randomUUID();
                        await saveMontageTemplate(montage.id, id, item.blob);
                        templates.push({ id, ...item.template });
                      }
                      commit({ ...montage, useTemplates: true, templates });
                      toast.success(`${templates.length} template${templates.length > 1 ? "s" : ""} na revista.`);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Não foi possível ler o ZIP.");
                    } finally {
                      setBusy("");
                    }
                  })();
                }}
              />
            </label>
            {montage.templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                O ZIP ainda não entrou. O lugar da foto pode ser o espaço em branco, o transparente ou a área magenta.
              </p>
            ) : (
              <ul className="space-y-1 text-sm">
                {montage.templates.map((template) => (
                  <li key={template.id}>
                    {template.name} · {template.slots.length} espaço{template.slots.length > 1 ? "s" : ""} vazio
                    {template.slots.length > 1 ? "s" : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Fotos da revista</h2>
        <p className="text-sm text-muted-foreground">
          Cada foto vira uma página. A capa usa o nome do formando, sem campo de texto.
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={buttonVariants({ variant: "outline", className: "h-10 cursor-pointer px-3" })}>
            Página de foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(event) => {
                const list = [...(event.target.files ?? [])];
                event.target.value = "";
                void addPhotos(list);
              }}
            />
          </label>
        </div>
      </section>

      <ol className="space-y-3">
        {pages.map((page, index) => (
          <li key={page.id} className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                Página {index + 1} · {page.kind === "capa" ? "Capa" : "Foto"}
              </h3>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={index === 0} onClick={() => move(index, -1)}>
                  Subir
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={index === pages.length - 1} onClick={() => move(index, 1)}>
                  Descer
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => void remove(page)}>
                  Apagar
                </Button>
              </div>
            </div>
            {page.kind === "capa" ? (
              <p className="text-sm text-muted-foreground">A capa entra com o nome de quem está na montagem.</p>
            ) : null}
            {page.kind === "foto" ? (
              urls[page.photoId] ? (
                // Blob preview stays in this browser. next/image does not load object URLs.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[page.photoId]} alt="" className="aspect-[3/4] w-full max-w-[180px] rounded-md object-cover" />
              ) : (
                <div className="aspect-[3/4] w-full max-w-[180px] rounded-md bg-muted" />
              )
            ) : null}
          </li>
        ))}
      </ol>

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="text-sm">
          {pages.length} página{pages.length > 1 ? "s" : ""} nesta ordem
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={busy !== ""} onClick={() => void generate(true)}>
            {busy === "booklet" ? "Montando…" : "Gerar booklet"}
          </Button>
          <Button type="button" variant="outline" disabled={busy !== ""} onClick={() => void generate(false)}>
            {busy === "revista" ? "Montando…" : "PDF página a página"}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          O booklet é só da revista: as páginas entram em caderno, duas a duas, na ordem do grampo no meio.
        </p>
      </section>
    </div>
  );
}
