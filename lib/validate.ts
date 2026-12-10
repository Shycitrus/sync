import { isItemKind, isPayment } from "@/lib/catalog";
import { LinkError, directDropboxUrl } from "@/lib/dropbox";
import { isSignature } from "@/lib/signature";
import type { GraduateDraft, ItemKind, Payment } from "@/lib/types";

export function cleanName(value: string, max = 80): string | null {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < 3 || text.length > max) return null;
  return text;
}

export function cleanPhone(value: string): string | null {
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13 || text.length > 20) return null;
  return text;
}

export function cleanEmail(value: string): string | null {
  const text = value.trim();
  if (!text) return "";
  if (text.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return null;
  return text;
}

export function cleanUf(value: string): string | null {
  const text = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(text)) return null;
  return text;
}

export function cleanDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return value;
}

export function cleanOptionalDate(value: string): string | null {
  if (!value.trim()) return "";
  return cleanDate(value);
}

export function cleanText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function cleanMoney(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded < 0 || rounded > 100_000) return null;
  return rounded;
}

export function cleanQty(value: number): number | null {
  if (!Number.isInteger(value) || value < 1 || value > 20) return null;
  return value;
}

export function cleanDropbox(value: string): { ok: true; url: string } | { ok: false; message: string } {
  const text = value.trim();
  if (!text) return { ok: true, url: "" };
  if (text.length > 500) {
    return { ok: false, message: "O link do Dropbox está longo demais." };
  }
  try {
    directDropboxUrl(text);
  } catch (error) {
    const message = error instanceof LinkError ? error.message : "Link do Dropbox inválido.";
    return { ok: false, message };
  }
  return { ok: true, url: text };
}

export function cleanSignature(value: string): string | null {
  if (!value) return "";
  if (!isSignature(value)) return null;
  return value;
}

export function cleanTracking(value: string): string | null {
  const text = value.trim();
  if (!text) return "";
  if (!/^[A-Za-z0-9-]{4,40}$/.test(text)) return null;
  return text.toUpperCase();
}

export function parseGraduate(
  input: GraduateDraft,
): { ok: true; value: GraduateDraft } | { ok: false; message: string } {
  const name = cleanName(input.name);
  if (!name) return { ok: false, message: "Informe o nome do formando." };
  const phone = cleanPhone(input.phone);
  if (!phone) return { ok: false, message: "Informe um telefone do formando com DDD." };
  const email = cleanEmail(input.email);
  if (email === null) return { ok: false, message: "O e-mail do formando não está válido." };
  const course = cleanName(input.course, 80);
  if (!course) return { ok: false, message: "Informe o curso do formando." };
  const institution = cleanName(input.institution, 80);
  if (!institution) return { ok: false, message: "Informe a instituição." };
  const address = cleanName(input.address, 120);
  if (!address) return { ok: false, message: "Informe o endereço da visita." };
  const city = cleanName(input.city, 60);
  if (!city) return { ok: false, message: "Informe a cidade." };
  const state = cleanUf(input.state);
  if (!state) return { ok: false, message: "Informe a UF com duas letras." };
  const ceremonyOn = cleanOptionalDate(input.ceremonyOn);
  if (ceremonyOn === null) return { ok: false, message: "A data da colação não está válida." };
  const nextVisit = cleanOptionalDate(input.nextVisit);
  if (nextVisit === null) return { ok: false, message: "A data da próxima visita não está válida." };
  return {
    ok: true,
    value: {
      name,
      phone,
      email,
      course,
      institution,
      className: cleanText(input.className, 40),
      ceremonyOn,
      address,
      city,
      state,
      notes: cleanText(input.notes, 400),
      nextVisit,
    },
  };
}

export function parseSeller(input: {
  name: string;
  phone: string;
}): { ok: true; value: { name: string; phone: string } } | { ok: false; message: string } {
  const name = cleanName(input.name);
  if (!name) return { ok: false, message: "Informe o nome do vendedor." };
  const phone = cleanPhone(input.phone);
  if (!phone) return { ok: false, message: "Informe um telefone do vendedor com DDD." };
  return { ok: true, value: { name, phone } };
}

export function parsePayment(value: string): Payment | null {
  return isPayment(value) ? value : null;
}

export function parseKind(value: string): ItemKind | null {
  return isItemKind(value) ? value : null;
}
