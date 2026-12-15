import "server-only";

const BODY_CAP = 8_000;

export function json(status: number, body: object, extra?: HeadersInit): Response {
  const headers = new Headers(extra);
  headers.set("cache-control", "no-store");
  return Response.json(body, { status, headers });
}

export function refusedCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return false;
  return site !== "same-origin" && site !== "none";
}

export async function readBody(request: Request): Promise<{ body: unknown } | { error: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > BODY_CAP) {
    return { error: json(413, { error: "Esse pedido está grande demais." }) };
  }
  let text = "";
  try {
    text = await request.text();
  } catch {
    return { error: json(400, { error: "Não entendi o pedido." }) };
  }
  if (text.length > BODY_CAP) return { error: json(413, { error: "Esse pedido está grande demais." }) };
  try {
    return { body: JSON.parse(text) as unknown };
  } catch {
    return { error: json(400, { error: "Não entendi o pedido." }) };
  }
}
