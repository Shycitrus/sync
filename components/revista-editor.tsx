"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/bits";
import { DropboxPick } from "@/components/dropbox-pick";
import { imagesFromStudentFile } from "@/lib/photo-sources";
import { Button, buttonVariants } from "@/components/ui/button";
import { buildPhotoBooklet } from "@/lib/booklet";
import { deleteMontagePhoto, loadMontagePhoto, saveMontagePhoto } from "@/lib/files";
import type { CanvasFit, Graduate, Montage } from "@/lib/types";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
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
  const photoKey = montage.photos.map((photo) => photo.id).join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fit: CanvasFit = montage.canvasFit === "escala" ? "escala" : "recorte";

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

  async function addPhotos(list: File[]) {
    const images = list.filter((file) => file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name));
    if (images.length === 0) {
      toast.error("Envie fotos em JPG, PNG ou WebP.");
      return;
    }
    const photos = [...montage.photos];
    for (const file of images) {
      const id = crypto.randomUUID();
      await saveMontagePhoto(montage.id, id, file);
      photos.push({ id, name: file.name.slice(0, 120) || "foto.jpg" });
    }
    commit({ ...montage, photos });
  }

  async function remove(photoId: string) {
    await deleteMontagePhoto(montage.id, photoId);
    commit({ ...montage, photos: montage.photos.filter((photo) => photo.id !== photoId) });
  }

  async function generate() {
    setBusy(true);
    try {
      const blobs: Blob[] = [];
      for (const photo of montage.photos) {
        const blob = await loadMontagePhoto(montage.id, photo.id);
        if (!blob) throw new Error(`Faltou a foto ${photo.name}.`);
        blobs.push(blob);
      }
      const file = await buildPhotoBooklet(blobs, fit);
      download(file, `revista-${fileSlug(graduate?.name || title)}-24x30.pdf`);
      toast.success("Booklet gerado, 24 × 30 cm.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o booklet.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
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
        <h2 className="text-sm font-medium">Booklet 24 × 30 cm</h2>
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
                void addPhotos(list);
              }}
            />
          </label>
          <DropboxPick
            mode="photos"
            disabled={busy}
            onPhotos={(file) => {
              void imagesFromStudentFile({ name: file.name, blob: file }).then((images) =>
                addPhotos(images.map((image) => new File([image.blob], image.name, { type: image.blob.type || "image/jpeg" }))),
              );
            }}
          />
          <Button type="button" variant={fit === "escala" ? "default" : "outline"} onClick={() => commit({ ...montage, canvasFit: "escala" })}>
            Escala
          </Button>
          <Button type="button" variant={fit === "recorte" ? "default" : "outline"} onClick={() => commit({ ...montage, canvasFit: "recorte" })}>
            Recorte
          </Button>
          <Button type="button" disabled={busy || montage.photos.length === 0} onClick={() => void generate()}>
            {busy ? "Montando…" : "Gerar booklet"}
          </Button>
        </div>
        {montage.photos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma foto.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {montage.photos.map((photo, index) => (
              <li key={photo.id} className="rounded-lg p-3 ring-1 ring-foreground/10">
                {urls[photo.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[photo.id]} alt="" className="aspect-[4/5] w-full rounded-md object-cover" />
                ) : (
                  <div className="aspect-[4/5] rounded-md bg-muted" />
                )}
                <p className="mt-2 truncate text-sm">{photo.name}</p>
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0}
                    onClick={() => {
                      const photos = [...montage.photos];
                      const current = photos[index];
                      const previous = photos[index - 1];
                      if (!current || !previous) return;
                      photos[index - 1] = current;
                      photos[index] = previous;
                      commit({ ...montage, photos });
                    }}
                  >
                    Subir
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void remove(photo.id)}>
                    Tirar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
