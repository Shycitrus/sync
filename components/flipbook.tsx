"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { MagazinePage } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Face({ page, url }: { page: MagazinePage; url?: string }) {
  if (page.kind === "capa") {
    return (
      <div className="flex h-full flex-col justify-between bg-primary p-6 text-primary-foreground">
        <p className="text-xs font-medium tracking-[0.22em]">REVISTA</p>
        <div>
          <p className="font-[family-name:var(--font-script)] text-5xl leading-none">{page.title || "Formatura"}</p>
          {page.subtitle ? <p className="mt-3 text-sm">{page.subtitle}</p> : null}
          {page.line ? <p className="mt-1 text-sm text-primary-foreground/80">{page.line}</p> : null}
        </div>
      </div>
    );
  }
  if (page.kind === "texto") {
    return <div className="h-full bg-[#f6f3ee]" />;
  }
  return (
    <div className="relative h-full bg-[#f6f3ee]">
      {url ? (
        // The photo lives only in this browser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full bg-[#ece7df]" />
      )}
    </div>
  );
}

function Sheet({ page, url }: { page?: MagazinePage; url?: string }) {
  if (!page) return <div className="h-full w-full bg-[#f7f4ee]" />;
  return <Face page={page} url={url} />;
}

function pageAt(pages: MagazinePage[], index: number): MagazinePage | undefined {
  return pages[index];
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
  const spreads = Math.max(1, Math.ceil(Math.max(count, 1) / 2));
  const [spread, setSpread] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [over, setOver] = useState(false);
  const [motion, setMotion] = useState<{ dir: 1 | -1; progress: number } | null>(null);
  const spreadRef = useRef(0);
  const movingRef = useRef(false);
  const frame = useRef(0);
  const safeSpread = Math.min(spread, spreads - 1);
  const leftIndex = safeSpread * 2;
  const rightIndex = leftIndex + 1;

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (count < 2 || movingRef.current) return;
      const max = Math.max(1, Math.ceil(count / 2));
      const current = Math.min(spreadRef.current, max - 1);
      const next = (current + dir + max) % max;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        spreadRef.current = next;
        setSpread(next);
        return;
      }
      movingRef.current = true;
      const started = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - started) / 900);
        const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        setMotion({ dir, progress: eased });
        if (progress < 1) {
          frame.current = requestAnimationFrame(step);
          return;
        }
        spreadRef.current = next;
        movingRef.current = false;
        setSpread(next);
        setMotion(null);
      };
      frame.current = requestAnimationFrame(step);
    },
    [count],
  );

  useEffect(() => {
    return () => cancelAnimationFrame(frame.current);
  }, []);

  useEffect(() => {
    if (!playing || count < 2 || motion) return;
    const timer = window.setTimeout(() => turn(1), 3200);
    return () => window.clearTimeout(timer);
  }, [playing, count, motion, turn, safeSpread]);

  function take(files: File[]) {
    const images = files.filter((file) => file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name));
    if (images.length === 0) return;
    onFiles(images);
    setPlaying(true);
  }

  const from = safeSpread;
  const max = Math.max(1, Math.ceil(Math.max(count, 1) / 2));
  const dest = motion ? (from + motion.dir + max) % max : from;
  const progress = motion?.progress ?? 0;
  const forward = motion?.dir !== -1;
  const angle = motion ? (forward ? -progress * 180 : progress * 180) : 0;
  const onRight = forward ? angle >= -90 : angle > 90;
  const rotate = !motion ? 0 : onRight ? (forward ? angle : angle - 180) : forward ? angle + 180 : angle;
  const shade = Math.sin(progress * Math.PI) * 0.4;
  const leafFront = motion
    ? forward
      ? pageAt(pages, from * 2 + 1)
      : pageAt(pages, from * 2)
    : undefined;
  const leafBack = motion
    ? forward
      ? pageAt(pages, dest * 2)
      : pageAt(pages, dest * 2 + 1)
    : undefined;
  const underLeft = motion ? pageAt(pages, (forward ? from : dest) * 2) : pageAt(pages, leftIndex);
  const underRight = motion ? pageAt(pages, (forward ? dest : from) * 2 + 1) : pageAt(pages, rightIndex);
  const shownLeft = motion ? underLeft : pageAt(pages, leftIndex);
  const shownRight = motion ? underRight : pageAt(pages, rightIndex);
  const leafPage = onRight ? leafFront : leafBack;

  return (
    <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-medium">Revista passando</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Solte as fotos aqui. A revista abre nas duas páginas e folheia sozinha.
        </p>
      </div>
      <div
        className={cn("relative rounded-xl bg-[#e7e4df] px-3 py-10 sm:px-10", over && "ring-2 ring-primary")}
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
        <div className="mx-auto w-full max-w-3xl [perspective:1800px]">
          <div className="relative [transform:rotateX(10deg)] [transform-style:preserve-3d]">
            <div className="pointer-events-none absolute -bottom-7 left-[10%] right-[10%] h-8 rounded-[100%] bg-black/25 blur-md" />
            <div className="absolute top-1 -left-2 bottom-1 w-2 rounded-l-sm bg-[#d9d3c8] shadow-sm" />
            <div className="absolute top-2 -left-3.5 bottom-2 w-1.5 rounded-l-sm bg-[#cfc8bc]" />
            <div className="absolute top-1 -right-2 bottom-1 w-2 rounded-r-sm bg-[#d9d3c8] shadow-sm" />
            <div className="absolute top-2 -right-3.5 bottom-2 w-1.5 rounded-r-sm bg-[#cfc8bc]" />
            <div
              className="relative grid aspect-[3/2] grid-cols-2 rounded-sm bg-[#f7f4ee] shadow-[0_22px_50px_rgba(0,0,0,0.28)] [transform-style:preserve-3d]"
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                turn(event.clientX - box.left > box.width / 2 ? 1 : -1);
              }}
            >
              <div className="relative overflow-hidden border-r border-black/10">
                <Sheet page={shownLeft} url={shownLeft?.kind === "foto" ? urls[shownLeft.photoId] : undefined} />
              </div>
              <div className="relative overflow-hidden">
                <Sheet page={shownRight} url={shownRight?.kind === "foto" ? urls[shownRight.photoId] : undefined} />
              </div>
              <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-6 -translate-x-1/2 bg-gradient-to-r from-transparent via-black/20 to-transparent" />
              {motion ? (
                <div
                  className="absolute top-0 z-20 h-full w-1/2"
                  style={{
                    left: onRight ? "50%" : "0%",
                    transformOrigin: onRight ? "left center" : "right center",
                    transform: `rotateY(${rotate}deg)`,
                  }}
                >
                  <div className="absolute inset-0 overflow-hidden bg-[#f7f4ee] shadow-[-12px_0_24px_rgba(0,0,0,0.12)]">
                    <Sheet page={leafPage} url={leafPage?.kind === "foto" ? urls[leafPage.photoId] : undefined} />
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(${onRight ? "to left" : "to right"}, rgba(0,0,0,${shade}), transparent 55%)`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="absolute top-1/2 left-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md disabled:opacity-40"
          aria-label="Página anterior"
          disabled={count < 2 || motion !== null}
          onClick={() => turn(-1)}
        >
          <ChevronLeftIcon className="size-5" />
        </button>
        <button
          type="button"
          className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md disabled:opacity-40"
          aria-label="Próxima página"
          disabled={count < 2 || motion !== null}
          onClick={() => turn(1)}
        >
          <ChevronRightIcon className="size-5" />
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {count === 0 ? "Nenhuma página" : `Páginas ${leftIndex + 1}${pages[rightIndex] ? `–${rightIndex + 1}` : ""} de ${count}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={count < 2 || motion !== null} onClick={() => turn(-1)}>
            Anterior
          </Button>
          <Button type="button" variant="outline" disabled={count < 2} onClick={() => setPlaying((value) => !value)}>
            {playing ? "Pausar" : "Passar"}
          </Button>
          <Button type="button" variant="outline" disabled={count < 2 || motion !== null} onClick={() => turn(1)}>
            Próxima
          </Button>
        </div>
      </div>
    </section>
  );
}
