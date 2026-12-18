import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { contain, padToSignature, saddleSides } from "@/lib/fit";
import type { CanvasFit } from "@/lib/types";

const CM = 72 / 2.54;
const REVISTA_W = 24 * CM;
const REVISTA_H = 30 * CM;

const PAGE_W = 841.89;
const PAGE_H = 595.28;

export async function imageToJpeg(blob: Blob): Promise<Uint8Array> {
  if (blob.type === "image/jpeg") return new Uint8Array(await blob.arrayBuffer());
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error("Não foi possível ler a foto.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível ler a foto.");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const output = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("Não foi possível ler a foto."))), "image/jpeg", 0.9);
  });
  return new Uint8Array(await output.arrayBuffer());
}

export async function buildBooklet(pages: (Blob | null)[]): Promise<Blob> {
  const total = padToSignature(pages.filter(Boolean).length);
  if (total === 0) throw new Error("Inclua pelo menos uma foto no booklet.");
  const padded: (Blob | null)[] = [...pages.filter((page): page is Blob => page !== null)];
  while (padded.length < total) padded.push(null);

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const images = await Promise.all(
    padded.map(async (page) => {
      if (!page) return null;
      try {
        return await pdf.embedJpg(await imageToJpeg(page));
      } catch (error) {
        if (error instanceof Error && error.message === "Não foi possível ler a foto.") throw error;
        throw new Error("Não foi possível ler a foto.");
      }
    }),
  );
  const half = PAGE_W / 2;
  const margin = 18;

  function drawHalf(
    target: ReturnType<PDFDocument["addPage"]>,
    image: (typeof images)[number],
    side: 0 | 1,
    pageNumber: number,
  ) {
    const boxX = side * half + margin;
    const boxY = 28;
    const boxW = half - margin * 2;
    const boxH = PAGE_H - boxY - margin;
    if (image) {
      const placed = contain(image.width, image.height, boxW, boxH);
      target.drawImage(image, {
        x: boxX + placed.x,
        y: boxY + placed.y,
        width: placed.w,
        height: placed.h,
      });
    }
    const label = String(pageNumber);
    const width = font.widthOfTextAtSize(label, 8);
    target.drawText(label, {
      x: side * half + (half - width) / 2,
      y: 12,
      size: 8,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });
  }

  for (const side of saddleSides(total)) {
    const sheet = pdf.addPage([PAGE_W, PAGE_H]);
    drawHalf(sheet, images[side.left - 1] ?? null, 0, side.left);
    drawHalf(sheet, images[side.right - 1] ?? null, 1, side.right);
  }

  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}

export async function imposeBooklet(bytes: ArrayBuffer): Promise<Blob> {
  const src = await PDFDocument.load(bytes);
  const count = src.getPageCount();
  const total = padToSignature(count);
  if (total === 0) throw new Error("A revista precisa de ao menos uma página.");
  const dest = await PDFDocument.create();
  const embedded = await dest.embedPdf(bytes, Array.from({ length: count }, (_, index) => index));
  const first = src.getPage(0);
  const pageW = first.getWidth();
  const pageH = first.getHeight();
  for (const side of saddleSides(total)) {
    const sheet = dest.addPage([pageW * 2, pageH]);
    const left = embedded[side.left - 1];
    const right = embedded[side.right - 1];
    if (left) sheet.drawPage(left, { x: 0, y: 0, width: pageW, height: pageH });
    if (right) sheet.drawPage(right, { x: pageW, y: 0, width: pageW, height: pageH });
  }
  const out = await dest.save();
  return new Blob([Uint8Array.from(out)], { type: "application/pdf" });
}

async function pageJpeg(photo: Blob, fit: CanvasFit): Promise<Uint8Array> {
  const width = Math.round((REVISTA_W / 72) * 120);
  const height = Math.round((REVISTA_H / 72) * 120);
  const bitmap = await createImageBitmap(photo);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Não foi possível ler a foto.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  if (fit === "escala") {
    const placed = contain(bitmap.width, bitmap.height, width, height);
    context.drawImage(bitmap, placed.x, placed.y, placed.w, placed.h);
  } else {
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const drawW = bitmap.width * scale;
    const drawH = bitmap.height * scale;
    context.drawImage(bitmap, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  }
  bitmap.close();
  const output = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("Não foi possível ler a foto."))), "image/jpeg", 0.9);
  });
  return new Uint8Array(await output.arrayBuffer());
}

export async function buildPhotoBooklet(photos: Blob[], fit: CanvasFit): Promise<Blob> {
  if (photos.length === 0) throw new Error("Inclua pelo menos uma foto.");
  const total = padToSignature(photos.length);
  const pdf = await PDFDocument.create();
  const pages: (Uint8Array | null)[] = [];
  for (const photo of photos) pages.push(await pageJpeg(photo, fit));
  while (pages.length < total) pages.push(null);
  const images = await Promise.all(pages.map(async (page) => (page ? pdf.embedJpg(page) : null)));
  for (const side of saddleSides(total)) {
    const sheet = pdf.addPage([REVISTA_W * 2, REVISTA_H]);
    const left = images[side.left - 1];
    const right = images[side.right - 1];
    if (left) sheet.drawImage(left, { x: 0, y: 0, width: REVISTA_W, height: REVISTA_H });
    if (right) sheet.drawImage(right, { x: REVISTA_W, y: 0, width: REVISTA_W, height: REVISTA_H });
  }
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
