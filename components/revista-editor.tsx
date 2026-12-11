"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteMontagePhoto, loadMontagePhoto, saveMontagePhoto } from "@/lib/files";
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
  const pages = montage.pages.length > 0 ? montage.pages : [coverDraft(graduate)];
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

  function patch(id: string, next: MagazinePage) {
    save(pages.map((page) => (page.id === id ? next : page)));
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
    const room = 32 - pages.length;
    if (room <= 0) {
      toast.error("A revista aceita até 32 páginas.");
      return;
    }
    const slice = images.slice(0, room);
    const addedPages: MagazinePage[] = [];
    const addedPhotos = [];
    for (const file of slice) {
      const id = crypto.randomUUID();
      await saveMontagePhoto(montage.id, id, file);
      addedPhotos.push({ id, name: file.name.slice(0, 120) || "foto.jpg" });
      addedPages.push({ id: crypto.randomUUID(), kind: "foto", photoId: id, caption: "" });
    }
    save([...pages, ...addedPages], [...montage.photos, ...addedPhotos]);
    if (images.length > room) toast.message("Entraram só as fotos que cabem. O limite é 32 páginas.");
  }

  function addText() {
    if (pages.length >= 32) {
      toast.error("A revista aceita até 32 páginas.");
      return;
    }
    save([...pages, { id: crypto.randomUUID(), kind: "texto", title: "", body: "" }]);
  }

  async function generate() {
    setBusy("revista");
    try {
      const file = await buildRevista(pages, (photoId) => loadMontagePhoto(montage.id, photoId));
      download(file, `revista-${fileSlug(graduate?.name || "formatura")}.pdf`);
      toast.success("Revista gerada.");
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

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Revista do zero</h2>
        <p className="text-sm text-muted-foreground">
          A capa já vem com o nome do formando. Você escreve as páginas e coloca as fotos que entram na revista. O arquivo sai daqui.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={addText}>
            Página de texto
          </Button>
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
                Página {index + 1} · {page.kind === "capa" ? "Capa" : page.kind === "texto" ? "Texto" : "Foto"}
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
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-[#f4f7f4] p-4 ring-1 ring-foreground/10 sm:col-span-2">
                  <p className="text-xs font-medium tracking-wide text-primary">REVISTA</p>
                  <p className="mt-3 text-2xl font-semibold tracking-tight">{page.title || "Revista"}</p>
                  {page.subtitle ? <p className="mt-2 text-sm">{page.subtitle}</p> : null}
                  {page.line ? <p className="mt-1 text-sm text-muted-foreground">{page.line}</p> : null}
                </div>
                <Field label="Nome na capa">
                  <Input value={page.title} onChange={(event) => patch(page.id, { ...page, title: event.target.value })} />
                </Field>
                <Field label="Curso e turma">
                  <Input value={page.subtitle} onChange={(event) => patch(page.id, { ...page, subtitle: event.target.value })} />
                </Field>
                <Field label="Escola">
                  <Input value={page.line} onChange={(event) => patch(page.id, { ...page, line: event.target.value })} />
                </Field>
              </div>
            ) : null}
            {page.kind === "texto" ? (
              <div className="grid gap-3">
                <Field label="Título">
                  <Input value={page.title} onChange={(event) => patch(page.id, { ...page, title: event.target.value })} />
                </Field>
                <Field label="Texto" hint="Se passar de uma página, o PDF continua na seguinte.">
                  <Textarea
                    rows={6}
                    value={page.body}
                    onChange={(event) => patch(page.id, { ...page, body: event.target.value })}
                  />
                </Field>
              </div>
            ) : null}
            {page.kind === "foto" ? (
              <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                {urls[page.photoId] ? (
                  // Blob preview stays in this browser. next/image does not load object URLs.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[page.photoId]} alt="" className="aspect-[3/4] w-full rounded-md object-cover" />
                ) : (
                  <div className="aspect-[3/4] rounded-md bg-muted" />
                )}
                <Field label="Legenda">
                  <Input value={page.caption} onChange={(event) => patch(page.id, { ...page, caption: event.target.value })} />
                </Field>
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="text-sm">
          {pages.length} página{pages.length > 1 ? "s" : ""} nesta ordem
        </p>
        <Button type="button" disabled={busy === "revista"} onClick={() => void generate()}>
          {busy === "revista" ? "Montando…" : "Gerar revista"}
        </Button>
      </section>
    </div>
  );
}
