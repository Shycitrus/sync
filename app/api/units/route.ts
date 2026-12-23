import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { createUnit } from "@/lib/server/units";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const body = parsed.body && typeof parsed.body === "object" ? (parsed.body as { school?: unknown; ceremonyOn?: unknown }) : {};
  const result = await createUnit(session, String(body.school ?? ""), String(body.ceremonyOn ?? ""));
  if (!result.ok) return json(422, { error: result.message });
  return json(200, { unit: result.unit });
}
