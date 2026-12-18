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

function erode(mask: Uint8Array, width: number, height: number): Uint8Array {
  const next = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (!mask[index]) continue;
      let keep = true;
      for (let dy = -1; dy <= 1 && keep; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height || !mask[ny * width + nx]) {
            keep = false;
            break;
          }
        }
      }
      next[index] = keep ? 1 : 0;
    }
  }
  return next;
}

function flood(mask: Uint8Array, width: number, height: number, seeds: number[]): Uint8Array {
  const seen = new Uint8Array(mask.length);
  const stack = [...seeds];
  for (const seed of seeds) seen[seed] = 1;
  while (stack.length > 0) {
    const index = stack.pop() ?? 0;
    const cx = index % width;
    const neighbors = [index - 1, index + 1, index - width, index + width];
    for (const next of neighbors) {
      if (next < 0 || next >= mask.length || seen[next] || !mask[next]) continue;
      const nx = next % width;
      if (Math.abs(nx - cx) > 1) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  return seen;
}

function interior(mask: Uint8Array, width: number, height: number): Uint8Array {
  const seeds: number[] = [];
  for (let x = 0; x < width; x += 1) {
    if (mask[x]) seeds.push(x);
    const bottom = (height - 1) * width + x;
    if (mask[bottom]) seeds.push(bottom);
  }
  for (let y = 0; y < height; y += 1) {
    const left = y * width;
    const right = left + width - 1;
    if (mask[left]) seeds.push(left);
    if (mask[right]) seeds.push(right);
  }
  const outside = flood(mask, width, height, seeds);
  const holes = new Uint8Array(mask.length);
  for (let index = 0; index < mask.length; index += 1) {
    if (mask[index] && !outside[index]) holes[index] = 1;
  }
  return holes;
}

function boxes(mask: Uint8Array, width: number, height: number, minRatio: number): Slot[] {
  const seen = new Uint8Array(mask.length);
  const slots: Slot[] = [];
  const minArea = Math.round(width * height * minRatio);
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
      const rectangular = area / (boxW * boxH);
      if (area < minArea || boxW < 8 || boxH < 8 || rectangular < 0.62) continue;
      if (boxW / width > 0.92 && boxH / height > 0.92) continue;
      slots.push({ x: minX / width, y: minY / height, w: boxW / width, h: boxH / height });
    }
  }
  return slots.sort((a, b) => a.y - b.y || a.x - b.x).slice(0, 12);
}

function isPaper(r: number, g: number, b: number, a: number): boolean {
  if (a < 200) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return min >= 228 && max - min <= 24;
}

export function findSlotsInPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { slots: Slot[]; under: boolean } {
  const pixels = width * height;
  const transparent = maskOf(data, width, height, (_r, _g, _b, a) => a < 24);
  const transparentRatio = count(transparent) / pixels;
  if (transparentRatio > 0.02 && transparentRatio < 0.85) {
    const slots = boxes(transparent, width, height, 0.015);
    if (slots.length > 0) return { slots, under: true };
  }
  const magenta = maskOf(data, width, height, (r, g, b, a) => a > 200 && r > 220 && g < 50 && b > 220);
  const magentaRatio = count(magenta) / pixels;
  if (magentaRatio > 0.02 && magentaRatio < 0.85) {
    const slots = boxes(magenta, width, height, 0.015);
    if (slots.length > 0) return { slots, under: false };
  }
  const paper = maskOf(data, width, height, isPaper);
  const softened = Math.min(width, height) > 80 ? erode(paper, width, height) : paper;
  const holes = boxes(interior(softened, width, height), width, height, 0.02);
  if (holes.length > 0) return { slots: holes, under: false };
  const islands = boxes(softened, width, height, 0.03).filter((slot) => slot.w < 0.85 && slot.h < 0.85);
  if (islands.length > 0) return { slots: islands, under: false };
  return { slots: [], under: true };
}

async function readable(blob: Blob): Promise<Blob> {
  const buffer = await blob.arrayBuffer();
  return new Blob([buffer], { type: blob.type || "image/png" });
}

export async function findSlots(blob: Blob): Promise<{ slots: Slot[]; under: boolean }> {
  const bitmap = await createImageBitmap(await readable(blob));
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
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
  return findSlotsInPixels(data, width, height);
}
