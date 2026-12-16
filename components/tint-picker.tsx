"use client";

import { useSyncExternalStore } from "react";
import { TINTS, TINT_KEY, applyTint, paintTint, readTint, sameTint, swatch, tintFromHex, type Tint } from "@/lib/tint";
import { cn } from "@/lib/utils";

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== TINT_KEY) return;
    paintTint(readTint());
    listener();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("sync-cor", listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("sync-cor", listener);
  };
}

function snapshot() {
  return localStorage.getItem(TINT_KEY) ?? "";
}

export function TintPicker({ surface = "sidebar" }: { surface?: "sidebar" | "page" }) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const tint: Tint | null = raw ? readTint() : null;

  function choose(next: Tint | null) {
    applyTint(next);
    window.dispatchEvent(new Event("sync-cor"));
  }

  const quiet = surface === "sidebar" ? "text-sidebar-foreground/60" : "text-muted-foreground";
  const offset = surface === "sidebar" ? "ring-offset-sidebar" : "ring-offset-card";
  const mark = surface === "sidebar" ? "ring-white" : "ring-foreground";
  const custom = Boolean(tint && !TINTS.some((option) => sameTint(tint, option.tint)));

  return (
    <div className="px-1">
      <p className={cn("text-xs", quiet)}>Cor deste navegador</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Cor deste navegador">
        {TINTS.map((option) => {
          const selected = sameTint(tint, option.tint);
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={option.label}
              title={option.label}
              onClick={() => choose(option.tint)}
              className={cn(
                "size-6 rounded-full ring-offset-2",
                selected ? cn("ring-2", mark, offset) : "ring-1 ring-black/15",
              )}
              style={{ background: swatch(option.tint) }}
            />
          );
        })}
        <label
          className={cn(
            "relative size-6 cursor-pointer overflow-hidden rounded-full ring-offset-2",
            custom ? cn("ring-2", mark, offset) : "ring-1 ring-black/15",
          )}
          style={{ background: "conic-gradient(oklch(0.62 0.18 25), oklch(0.75 0.15 85), oklch(0.62 0.14 158), oklch(0.55 0.16 255), oklch(0.55 0.18 310), oklch(0.62 0.18 25))" }}
          title="Outra cor"
        >
          <span className="sr-only">Outra cor</span>
          <input
            type="color"
            aria-label="Outra cor"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={(event) => {
              const next = tintFromHex(event.target.value);
              if (next) choose(next);
            }}
          />
        </label>
      </div>
    </div>
  );
}
