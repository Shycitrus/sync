export type Slot = { x: number; y: number; w: number; h: number };

type Pixel = (r: number, g: number, b: number, a: number) => boolean;

function maskOf(data: Uint8ClampedArray, width: number, height: number, hit: Pixel): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let index = 0; index < mask.length; index += 1) {
    const offset = index * 4;
    mask[index] = hit(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0, data[offset + 3] ?? 0) ? 1 : 0;
  }
  return mask;
}

function count(mask: Uint8Array): number {
  let total = 0;
  for (const bit of mask) total += bit;
  return total;
}

function boxes(mask: Uint8Array, width: number, height: number): Slot[] {
  const seen = new Uint8Array(mask.length);
  const slots: Slot[] = [];
  const minArea = Math.round(width * height * 0.015);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = y * width + x;
      if (!mask[start] || seen[start]) continue;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;
      const stack = [start];
      seen[start] = 1;
      while (stack.length > 0) {
        const index = stack.pop() ?? 0;
        area += 1;
        const cx = index % width;
        const cy = (index - cx) / width;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const neighbors = [index - 1, index + 1, index - width, index + width];
        for (const next of neighbors) {
          if (next < 0 || next >= mask.length || seen[next] || !mask[next]) continue;
          const nx = next % width;
          if (Math.abs(nx - cx) > 1) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      if (area < minArea || boxW < 8 || boxH < 8) continue;
      slots.push({ x: minX / width, y: minY / height, w: boxW / width, h: boxH / height });
    }
  }
  return slots.sort((a, b) => a.y - b.y || a.x - b.x).slice(0, 12);
}

async function readable(blob: Blob): Promise<Blob> {
  const buffer = await blob.arrayBuffer();
  return new Blob([buffer], { type: blob.type || "image/png" });
}

export async function findSlots(blob: Blob): Promise<{ slots: Slot[]; under: boolean }> {
  const bitmap = await createImageBitmap(await readable(blob));
  const scale = Math.min(1, 220 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    return { slots: [], under: true };
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const data = context.getImageData(0, 0, width, height).data;
  const pixels = width * height;
  const transparent = maskOf(data, width, height, (_r, _g, _b, a) => a < 24);
  const transparentRatio = count(transparent) / pixels;
  if (transparentRatio > 0.02 && transparentRatio < 0.85) {
    return { slots: boxes(transparent, width, height), under: true };
  }
  const magenta = maskOf(data, width, height, (r, g, b, a) => a > 200 && r > 220 && g < 50 && b > 220);
  const magentaRatio = count(magenta) / pixels;
  if (magentaRatio > 0.02 && magentaRatio < 0.85) {
    return { slots: boxes(magenta, width, height), under: false };
  }
  return { slots: [], under: true };
}
