import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { imageToJpeg } from "@/lib/booklet";
import type { MontageTemplate } from "@/lib/types";
import { findSlots } from "@/lib/slots";

const PAGE_W = 595.28;

async function readable(blob: Blob): Promise<Blob> {
  const buffer = await blob.arrayBuffer();
  return new Blob([buffer], { type: blob.type || "image/png" });
}

export async function templatesFromZip(file: Blob): Promise<{ name: string; blob: Blob; template: Omit<MontageTemplate, "id"> }[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files)
    .filter((entry) => !entry.dir && /\.(png|jpe?g|webp)$/i.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  if (entries.length === 0) throw new Error("O ZIP não tem PNG, JPG ou WebP.");
  if (entries.length > 40) throw new Error("O ZIP aceita até 40 templates.");
  const found = [];
  for (const entry of entries.slice(0, 40)) {
    const bytes = await entry.async("uint8array");
    const name = entry.name.split("/").pop() || "template.png";
    const type = name.toLowerCase().endsWith(".png")
      ? "image/png"
      : name.toLowerCase().endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";
    const blob = new Blob([Uint8Array.from(bytes)], { type });
    const { slots, under } = await findSlots(blob);
    if (slots.length === 0) {
      throw new Error(`${name} não tem espaço em branco. Deixe a área da foto branca, transparente ou magenta.`);
    }
    found.push({ name: name.slice(0, 120), blob, template: { name: name.slice(0, 120), slots, under } });
  }
  return found;
}

async function composePage(template: Blob, under: boolean, slots: MontageTemplate["slots"], photos: Blob[]): Promise<Blob> {
  const frame = await createImageBitmap(await readable(template));
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext("2d");
  if (!context) {
    frame.close();
    throw new Error("Não foi possível montar o template.");
  }
  const ctx = context;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  async function drawPhotos() {
    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const photo = photos[index];
      if (!slot || !photo) continue;
      const bitmap = await createImageBitmap(await readable(photo));
      const boxW = slot.w * canvas.width;
      const boxH = slot.h * canvas.height;
      const scale = Math.max(boxW / bitmap.width, boxH / bitmap.height);
      const drawW = bitmap.width * scale;
      const drawH = bitmap.height * scale;
      const dx = slot.x * canvas.width + (boxW - drawW) / 2;
      const dy = slot.y * canvas.height + (boxH - drawH) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(slot.x * canvas.width, slot.y * canvas.height, boxW, boxH);
      ctx.clip();
      ctx.drawImage(bitmap, dx, dy, drawW, drawH);
      ctx.restore();
      bitmap.close();
    }
  }
  if (under) {
    await drawPhotos();
    ctx.drawImage(frame, 0, 0);
  } else {
    ctx.drawImage(frame, 0, 0);
    await drawPhotos();
  }
  frame.close();
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Não foi possível montar o template."))), "image/jpeg", 0.92);
  });
}

export async function buildTemplatedRevista(
  pages: { template: MontageTemplate; blob: Blob }[],
  photos: Blob[],
): Promise<Blob> {
  if (pages.length === 0) throw new Error("Envie o ZIP com os templates.");
  if (photos.length === 0) throw new Error("Coloque as fotos que entram nos espaços vazios.");
  const pdf = await PDFDocument.create();
  let cursor = 0;
  for (const page of pages) {
    const take = photos.slice(cursor, cursor + page.template.slots.length);
    cursor += page.template.slots.length;
    const composed = await composePage(page.blob, page.template.under, page.template.slots, take);
    const image = await pdf.embedJpg(await imageToJpeg(composed));
    const pageH = PAGE_W * (image.height / image.width);
    const sheet = pdf.addPage([PAGE_W, pageH]);
    sheet.drawImage(image, { x: 0, y: 0, width: PAGE_W, height: pageH });
  }
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
