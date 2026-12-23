import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { createTicket } from "@/lib/server/sac";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const body = parsed.body && typeof parsed.body === "object" ? (parsed.body as Record<string, unknown>) : {};
  const result = await createTicket(session, {
    saleId: String(body.saleId ?? ""),
    category: String(body.category ?? ""),
    description: String(body.description ?? ""),
    ownerId: String(body.ownerId ?? ""),
  });
  if (!result.ok) return json(422, { error: result.message });
  return json(200, { ticket: result.ticket });
}
