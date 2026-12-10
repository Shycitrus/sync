import { LinkError } from "@/lib/dropbox";
import { parseZipRequest } from "@/lib/zip-request";
import { buildOrderZip } from "@/lib/zip-os";

const BODY_CAP = 400_000;

function json(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function refusedCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return false;
  return site !== "same-origin" && site !== "none";
}

export async function POST(request: Request) {
  if (refusedCrossSite(request)) {
    return json(403, "Esse pedido não partiu do Prumo.");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > BODY_CAP) {
    return json(413, "O contrato está grande demais para montar o ZIP.");
  }
  let text = "";
  try {
    text = await request.text();
  } catch {
    return json(400, "Não entendi o pedido do ZIP.");
  }
  if (text.length > BODY_CAP) {
    return json(413, "O contrato está grande demais para montar o ZIP.");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return json(400, "Não entendi o pedido do ZIP.");
  }
  const parsed = parseZipRequest(payload);
  if (!parsed.ok) return json(400, parsed.message);
  try {
    const bytes = await buildOrderZip(parsed.value);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${parsed.value.number}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof LinkError ? error.message : "Não foi possível montar o ZIP.";
    return json(422, message);
  }
}
