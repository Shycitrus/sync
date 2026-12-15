import { PDFDocument } from "pdf-lib";
import { imageToJpeg } from "@/lib/booklet";
import type { AlbumFormat } from "@/lib/types";

const CM = 72 / 2.54;

export const ALBUM_FORMATS: Record<AlbumFormat, { label: string; width: number; height: number }> = {
  "305x235": { label: "30,5 × 23,5 cm", width: 30.5 * CM, height: 23.5 * CM },
  "355x265": { label: "35,5 × 26,5 cm", width: 35.5 * CM, height: 26.5 * CM },
};

export async function buildAlbum(photos: Blob[], format: AlbumFormat): Promise<Blob> {
  if (photos.length === 0) throw new Error("Inclua pelo menos uma foto no álbum.");
  const size = ALBUM_FORMATS[format];
  const pdf = await PDFDocument.create();
  for (const photo of photos) {
    const image = await pdf.embedJpg(await imageToJpeg(photo));
    const page = pdf.addPage([size.width, size.height]);
    const scale = Math.max(size.width / image.width, size.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, {
      x: (size.width - width) / 2,
      y: (size.height - height) / 2,
      width,
      height,
    });
  }
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
