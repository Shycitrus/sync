export const TINT_KEY = "sync.cor";

export type Tint = { h: number; c: 0 | 1 };

export const TINTS: { id: string; label: string; tint: Tint | null }[] = [
  { id: "verde", label: "Verde", tint: null },
  { id: "azul", label: "Azul", tint: { h: 255, c: 1 } },
  { id: "violeta", label: "Violeta", tint: { h: 310, c: 1 } },
  { id: "vinho", label: "Vinho", tint: { h: 25, c: 1 } },
  { id: "ambar", label: "Âmbar", tint: { h: 85, c: 1 } },
  { id: "grafite", label: "Grafite", tint: { h: 158, c: 0 } },
];

export const TINT_BOOT = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(TINT_KEY)});if(!raw)return;var tint=JSON.parse(raw);if(!tint||typeof tint.h!=="number"||!isFinite(tint.h))return;var h=((tint.h%360)+360)%360;var c=tint.c===0?0:1;var root=document.documentElement;root.style.setProperty("--tint-h",String(Math.round(h)));root.style.setProperty("--tint-c",String(c));}catch(e){}})();`;

export function readTint(): Tint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(TINT_KEY);
    if (!raw) return null;
    const tint = JSON.parse(raw) as Partial<Tint>;
    if (!tint || typeof tint.h !== "number" || !Number.isFinite(tint.h)) return null;
    const h = ((tint.h % 360) + 360) % 360;
    return { h: Math.round(h), c: tint.c === 0 ? 0 : 1 };
  } catch {
    return null;
  }
}

export function paintTint(tint: Tint | null) {
  const root = document.documentElement;
  if (!tint) {
    root.style.removeProperty("--tint-h");
    root.style.removeProperty("--tint-c");
    return;
  }
  const h = ((tint.h % 360) + 360) % 360;
  root.style.setProperty("--tint-h", String(Math.round(h)));
  root.style.setProperty("--tint-c", String(tint.c === 0 ? 0 : 1));
}

export function applyTint(tint: Tint | null) {
  paintTint(tint);
  if (!tint) {
    localStorage.removeItem(TINT_KEY);
    return;
  }
  const h = ((tint.h % 360) + 360) % 360;
  const next: Tint = { h: Math.round(h), c: tint.c === 0 ? 0 : 1 };
  localStorage.setItem(TINT_KEY, JSON.stringify(next));
}

export function sameTint(a: Tint | null, b: Tint | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.h === b.h && a.c === b.c;
}

export function tintFromHex(hex: string): Tint | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  const lin = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const r = lin(((value >> 16) & 255) / 255);
  const g = lin(((value >> 8) & 255) / 255);
  const b = lin((value & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bb);
  let hue = (Math.atan2(bb, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return { h: Math.round(hue), c: chroma < 0.02 ? 0 : 1 };
}

export function swatch(tint: Tint | null): string {
  if (!tint) return "oklch(0.44 0.1 158)";
  return `oklch(0.44 ${tint.c ? 0.1 : 0} ${tint.h})`;
}
