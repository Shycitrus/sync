import { fetchDropboxFile } from "@/lib/dropbox-fetch";
import { LinkError, safeFilename } from "@/lib/dropbox";

const BODY_CAP = 8_000;

function json(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function refusedCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return false;
  return site !== "same-origin" && site !== "none";
}

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, "Esse pedido não partiu do Sync.");
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > BODY_CAP) return json(413, "O link está grande demais.");
  let text = "";
  try {
    text = await request.text();
  } catch {
    return json(400, "Não entendi o link.");
  }
  if (text.length > BODY_CAP) return json(413, "O link está grande demais.");
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return json(400, "Não entendi o link.");
  }
  const url = payload && typeof payload === "object" && "url" in payload ? String(payload.url ?? "") : "";
  if (!url.trim()) return json(400, "Cole o link do Dropbox.");
  try {
    const file = await fetchDropboxFile(url);
    const name = safeFilename(file.filename, "dropbox");
    const lower = name.toLowerCase();
    const type = lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
        ? "image/webp"
        : lower.endsWith(".zip")
          ? "application/zip"
          : "image/jpeg";
    return new Response(Buffer.from(file.bytes), {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof LinkError ? error.message : "Não foi possível ler o link do Dropbox.";
    return json(422, message);
  }
}
