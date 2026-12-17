"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MagazinePage } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Face({ page, url }: { page: MagazinePage; url?: string }) {
  if (page.kind === "capa") {
    return (
      <div className="flex h-full flex-col justify-between bg-primary p-6 text-primary-foreground">
        <p className="text-xs font-medium tracking-[0.2em]">REVISTA</p>
        <div>
          <p className="font-[family-name:var(--font-script)] text-5xl leading-none">{page.title || "Formatura"}</p>
          {page.subtitle ? <p className="mt-3 text-sm">{page.subtitle}</p> : null}
          {page.line ? <p className="mt-1 text-sm text-primary-foreground/80">{page.line}</p> : null}
        </div>
      </div>
    );
  }
  if (page.kind === "texto") {
    return (
      <div className="flex h-full flex-col bg-[#f7f4ee] p-6 text-[#241c16]">
        <p className="text-xl font-semibold tracking-tight">{page.title || "Página"}</p>
        <p className="mt-3 overflow-hidden text-sm leading-relaxed whitespace-pre-wrap">{page.body}</p>
      </div>
    );
  }
  return (
    <div className="relative h-full bg-[#f7f4ee]">
      {url ? (
        // The photo lives only in this browser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full bg-[#ece7df]" />
      )}
      {page.caption ? (
        <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-4 text-sm text-white">
          {page.caption}
        </p>
      ) : null}
    </div>
  );
}

export function Flipbook({
  pages,
  urls,
  onFiles,
}: {
  pages: MagazinePage[];
  urls: Record<string, string>;
  onFiles: (files: File[]) => void;
}) {
  const count = pages.length;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [over, setOver] = useState(false);
  const [fold, setFold] = useState(0);
  const [moving, setMoving] = useState(false);
  const [snap, setSnap] = useState(false);
  const nextIndex = useRef(0);
  const safeAt = count === 0 ? 0 : ((at % count) + count) % count;
  const page = pages[safeAt];

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (count < 2 || moving) return;
      const next = (safeAt + dir + count) % count;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setAt(next);
        return;
      }
      nextIndex.current = next;
      setMoving(true);
      setFold(dir === 1 ? -90 : 90);
    },
    [count, moving, safeAt],
  );

  useEffect(() => {
    if (!playing || count < 2 || moving) return;
    const timer = window.setTimeout(() => turn(1), 3200);
    return () => window.clearTimeout(timer);
  }, [playing, count, moving, turn]);

  function folded() {
    if (!moving || Math.abs(fold) < 80) return;
    setAt(nextIndex.current);
    setSnap(true);
    setFold(fold > 0 ? -90 : 90);
    setMoving(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setSnap(false);
        setFold(0);
      });
    });
  }

  function take(files: File[]) {
    const images = files.filter((file) => file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name));
    if (images.length === 0) return;
    onFiles(images);
    setPlaying(true);
  }

  return (
    <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-medium">Revista passando</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Solte as fotos aqui. Cada uma vira uma página, e a revista folheia sozinha.
        </p>
      </div>
      <div
        className={cn("rounded-xl bg-[oklch(0.94_0.01_90)] px-4 py-8", over && "ring-2 ring-primary")}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take([...event.dataTransfer.files]);
        }}
      >
        <div className="mx-auto w-full max-w-xs [perspective:1200px]">
          <div className="relative [transform:rotateX(8deg)]">
            <div className="absolute top-3 -right-1 bottom-3 w-2 rounded-r bg-black/20" />
            <button
              type="button"
              className="relative block aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-r-md rounded-l-sm bg-[#f7f4ee] shadow-[0_18px_40px_rgba(0,0,0,0.28)]"
              aria-label={count > 1 ? "Virar a página" : "Capa da revista"}
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                turn(event.clientX - box.left > box.width / 2 ? 1 : -1);
              }}
            >
              <span
                className={cn("absolute inset-0 origin-left", snap ? "transition-none" : "transition-transform duration-500 ease-in-out")}
                style={{ transform: `rotateY(${fold}deg)` }}
                onTransitionEnd={(event) => {
                  if (event.propertyName === "transform") folded();
                }}
              >
                {page ? <Face page={page} url={page.kind === "foto" ? urls[page.photoId] : undefined} /> : null}
              </span>
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {count === 0 ? "Nenhuma página" : `Página ${safeAt + 1} de ${count}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={count < 2 || moving} onClick={() => turn(-1)}>
            Anterior
          </Button>
          <Button type="button" variant="outline" disabled={count < 2} onClick={() => setPlaying((value) => !value)}>
            {playing ? "Pausar" : "Passar"}
          </Button>
          <Button type="button" variant="outline" disabled={count < 2 || moving} onClick={() => turn(1)}>
            Próxima
          </Button>
        </div>
      </div>
    </section>
  );
}
