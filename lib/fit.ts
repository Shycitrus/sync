export type Placed = { x: number; y: number; w: number; h: number };

export function contain(imgW: number, imgH: number, boxW: number, boxH: number): Placed {
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

export function cover(
  imgW: number,
  imgH: number,
  boxW: number,
  boxH: number,
  focusX: number,
  focusY: number,
): Placed {
  const scale = Math.max(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { x: (boxW - w) * focusX, y: (boxH - h) * focusY, w, h };
}

export function padToSignature(count: number): number {
  if (count <= 0) return 0;
  return Math.ceil(count / 4) * 4;
}

export function saddleSides(pageCount: number): { left: number; right: number }[] {
  const sides: { left: number; right: number }[] = [];
  const sheets = pageCount / 4;
  for (let sheet = 0; sheet < sheets; sheet += 1) {
    sides.push({ left: pageCount - 2 * sheet, right: 2 * sheet + 1 });
    sides.push({ left: 2 * sheet + 2, right: pageCount - 2 * sheet - 1 });
  }
  return sides;
}
