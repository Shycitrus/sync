import JSZip from "jszip";

const IMAGE_NAME = /\.(jpe?g|png|webp)$/i;

function typeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export function isImageName(name: string): boolean {
  return IMAGE_NAME.test(name);
}

export async function imagesFromStudentFile(file: { name: string; blob: Blob }): Promise<{ name: string; blob: Blob }[]> {
  if (isImageName(file.name) || file.blob.type.startsWith("image/")) {
    return [{ name: file.name || "foto.jpg", blob: file.blob }];
  }
  const zipped = file.name.toLowerCase().endsWith(".zip") || file.blob.type === "application/zip";
  if (!zipped) return [];
  const zip = await JSZip.loadAsync(await file.blob.arrayBuffer());
  const found: { name: string; blob: Blob }[] = [];
  const entries = Object.values(zip.files).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  for (const entry of entries) {
    if (entry.dir || !IMAGE_NAME.test(entry.name)) continue;
    const name = entry.name.split("/").pop() || "foto.jpg";
    const raw = await entry.async("blob");
    found.push({ name, blob: raw.type ? raw : new Blob([raw], { type: typeFromName(name) }) });
    if (found.length >= 60) break;
  }
  return found;
}
