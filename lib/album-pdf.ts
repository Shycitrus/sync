import { PDFDocument } from "pdf-lib";
import type { AlbumFit, AlbumFormat } from "@/lib/types";

const CM = 72 / 2.54;

export const ALBUM_FORMATS: Record<AlbumFormat, { label: string; width: number; height: number }> = {
  "305x235": { label: "30,5 × 23,5 cm", width: 30.5 * CM, height: 23.5 * CM },
  "355x265": { label: "35,5 × 26,5 cm", width: 35.5 * CM, height: 26.5 * CM },
};

async function raster(photo: Blob, pageW: number, pageH: number, fit: AlbumFit): Promise<Uint8Array> {
  const width = Math.max(1, Math.round((pageW / 72) * 120));
  const height = Math.max(1, Math.round((pageH / 72) * 120));
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(photo);
  } catch {
    throw new Error("Não foi possível ler uma foto do álbum. Envie essa foto de novo.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Não foi possível ler uma foto do álbum.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  if (fit === "achatar") {
    context.drawImage(bitmap, 0, 0, width, height);
  } else {
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const drawW = bitmap.width * scale;
    const drawH = bitmap.height * scale;
    context.drawImage(bitmap, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  }
  bitmap.close();
  const output = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("Não foi possível achatar a foto."))), "image/jpeg", 0.9);
  });
  return new Uint8Array(await output.arrayBuffer());
}

export async function rotatePhoto(photo: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(photo);
  } catch {
    throw new Error("Não foi possível girar essa foto. Envie de novo.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.height;
  canvas.height = bitmap.width;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Não foi possível girar essa foto.");
  }
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(-Math.PI / 2);
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  return await new Promise((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("Não foi possível girar essa foto."))), "image/jpeg", 0.92);
  });
}

export async function buildAlbum(photos: Blob[], format: AlbumFormat, fit: AlbumFit = "achatar"): Promise<Blob> {
  if (photos.length === 0) throw new Error("Inclua pelo menos uma foto no álbum.");
  const size = ALBUM_FORMATS[format];
  const pdf = await PDFDocument.create();
  for (const photo of photos) {
    const bytes = await raster(photo, size.width, size.height, fit);
    const image = await pdf.embedJpg(bytes);
    const page = pdf.addPage([size.width, size.height]);
    page.drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
  }
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
