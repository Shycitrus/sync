import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { STUDIO } from "@/lib/catalog";
import { contain } from "@/lib/fit";
import { imageToJpeg } from "@/lib/booklet";
import type { MagazinePage } from "@/lib/types";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const ink = rgb(0.16, 0.2, 0.18);
const muted = rgb(0.38, 0.42, 0.4);
const green = rgb(0.22, 0.4, 0.33);
const cream = rgb(0.965, 0.975, 0.968);

function latin(value: string): string {
  return value.replace(/[^\n\r\t\u0020-\u00FF]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of latin(text).split(/\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function footer(sheet: PDFPage, font: PDFFont, pageNumber: number) {
  const label = String(pageNumber);
  const width = font.widthOfTextAtSize(label, 9);
  sheet.drawText(label, {
    x: (PAGE_W - width) / 2,
    y: 28,
    size: 9,
    font,
    color: muted,
  });
}

function drawCover(sheet: PDFPage, font: PDFFont, bold: PDFFont, page: Extract<MagazinePage, { kind: "capa" }>) {
  sheet.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: cream });
  sheet.drawRectangle({ x: 0, y: 0, width: 16, height: PAGE_H, color: green });
  sheet.drawText("REVISTA", { x: 56, y: PAGE_H - 88, size: 11, font, color: green });
  let y = PAGE_H - 150;
  const title = latin(page.title).trim() || "Revista";
  for (const line of wrap(title, bold, 32, PAGE_W - 108)) {
    sheet.drawText(line, { x: 56, y, size: 32, font: bold, color: ink });
    y -= 40;
  }
  y -= 6;
  const subtitle = latin(page.subtitle).trim();
  if (subtitle) {
    for (const line of wrap(subtitle, font, 14, PAGE_W - 108)) {
      sheet.drawText(line, { x: 56, y, size: 14, font, color: ink });
      y -= 20;
    }
  }
  const school = latin(page.line).trim();
  if (school) {
    y -= 8;
    for (const line of wrap(school, font, 12, PAGE_W - 108)) {
      sheet.drawText(line, { x: 56, y, size: 12, font, color: muted });
      y -= 16;
    }
  }
  sheet.drawText(STUDIO.trade, { x: 56, y: 48, size: 10, font, color: green });
}

function drawText(pdf: PDFDocument, font: PDFFont, bold: PDFFont, page: Extract<MagazinePage, { kind: "texto" }>, start: number): number {
  const title = latin(page.title).trim();
  const lines = page.body.trim() ? wrap(page.body, font, 12, PAGE_W - 112) : [];
  let index = 0;
  let number = start;
  let guard = 0;
  while (guard === 0 || index < lines.length) {
    guard += 1;
    if (guard > 8) break;
    number += 1;
    const sheet = pdf.addPage([PAGE_W, PAGE_H]);
    sheet.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: cream });
    let y = PAGE_H - 72;
    if (guard === 1 && title) {
      for (const line of wrap(title, bold, 22, PAGE_W - 112)) {
        sheet.drawText(line, { x: 56, y, size: 22, font: bold, color: ink });
        y -= 28;
      }
      y -= 10;
    } else if (guard > 1 && title) {
      sheet.drawText(title, { x: 56, y, size: 11, font, color: muted });
      y -= 28;
    }
    while (index < lines.length && y >= 64) {
      const line = lines[index] ?? "";
      if (line) sheet.drawText(line, { x: 56, y, size: 12, font, color: ink });
      y -= 18;
      index += 1;
    }
    footer(sheet, font, number);
    if (index >= lines.length) break;
  }
  return number;
}

function drawPhoto(sheet: PDFPage, font: PDFFont, image: PDFImage, caption: string, pageNumber: number) {
  sheet.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: rgb(1, 1, 1) });
  const text = latin(caption).trim();
  const boxW = PAGE_W - 80;
  const boxH = text ? PAGE_H - 170 : PAGE_H - 110;
  const placed = contain(image.width, image.height, boxW, boxH);
  const boxY = text ? 108 : 56;
  sheet.drawImage(image, {
    x: 40 + placed.x,
    y: boxY + placed.y,
    width: placed.w,
    height: placed.h,
  });
  if (text) {
    let y = 78;
    for (const line of wrap(text, font, 11, boxW).slice(0, 3)) {
      const width = font.widthOfTextAtSize(line, 11);
      sheet.drawText(line, { x: (PAGE_W - width) / 2, y, size: 11, font, color: muted });
      y -= 14;
    }
  }
  footer(sheet, font, pageNumber);
}

export async function buildRevista(
  pages: MagazinePage[],
  photo: (photoId: string) => Promise<Blob | null>,
): Promise<Blob> {
  if (pages.length === 0) throw new Error("A revista precisa de ao menos uma página.");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let number = 0;
  for (const page of pages) {
    if (page.kind === "capa") {
      number += 1;
      drawCover(pdf.addPage([PAGE_W, PAGE_H]), font, bold, page);
    } else if (page.kind === "texto") {
      number = drawText(pdf, font, bold, page, number);
    } else {
      const blob = await photo(page.photoId);
      if (!blob) throw new Error("Faltou uma foto da revista. Envie de novo.");
      let image: PDFImage;
      try {
        image = await pdf.embedJpg(await imageToJpeg(blob));
      } catch (error) {
        if (error instanceof Error && error.message === "Não foi possível ler a foto.") throw error;
        throw new Error("Não foi possível ler a foto.");
      }
      number += 1;
      drawPhoto(pdf.addPage([PAGE_W, PAGE_H]), font, image, page.caption, number);
    }
  }
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
