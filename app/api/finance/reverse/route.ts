import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { recordReversal } from "@/lib/server/finance";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const body = parsed.body && typeof parsed.body === "object" ? (parsed.body as Record<string, unknown>) : {};
  const result = await recordReversal(session, {
    installmentId: String(body.installmentId ?? ""),
    amount: Number(body.amount),
    note: String(body.note ?? ""),
  });
  if (!result.ok) return json(422, { error: result.message });
  return json(200, { entry: result.entry });
}
