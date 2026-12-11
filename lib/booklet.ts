import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { contain, padToSignature, saddleSides } from "@/lib/fit";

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
