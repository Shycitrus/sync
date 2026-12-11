import type { CanvasFit, CanvasFormat } from "@/lib/types";
import { contain, cover } from "@/lib/fit";

export function printPixels(format: CanvasFormat): { width: number; height: number } {
  return format === "30x40" ? { width: 1772, height: 2362 } : { width: 2362, height: 1772 };
}

export async function renderFotoTela(
  blob: Blob,
  format: CanvasFormat,
  fit: CanvasFit,
  focusX: number,
  focusY: number,
  longSide?: number,
): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error("Não foi possível ler a foto.");
  }
  const full = printPixels(format);
  const scale = longSide ? longSide / Math.max(full.width, full.height) : 1;
  const width = Math.max(1, Math.round(full.width * scale));
  const height = Math.max(1, Math.round(full.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Não foi possível montar a foto-tela.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const placed =
    fit === "recorte"
      ? cover(bitmap.width, bitmap.height, width, height, focusX, focusY)
      : contain(bitmap.width, bitmap.height, width, height);
  context.drawImage(bitmap, placed.x, placed.y, placed.w, placed.h);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (next) => (next ? resolve(next) : reject(new Error("Não foi possível montar a foto-tela."))),
      "image/jpeg",
      0.92,
    );
  });
}
