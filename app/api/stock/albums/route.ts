import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { createAlbum } from "@/lib/server/stock";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const body = parsed.body && typeof parsed.body === "object" ? (parsed.body as Record<string, unknown>) : {};
  const result = await createAlbum(session, {
    unitId: String(body.unitId ?? ""),
    graduateId: String(body.graduateId ?? ""),
    number: String(body.number ?? ""),
    photoCount: Number(body.photoCount),
    className: String(body.className ?? ""),
  });
  if (!result.ok) return json(422, { error: result.message });
  return json(200, { album: result.album });
}
