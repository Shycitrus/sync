import { readSession } from "@/lib/server/session";
import { json, refusedCrossSite } from "@/lib/server/http";
import { clearDropbox } from "@/lib/server/dropbox-api";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  if (session.role !== "admin") return json(403, { error: "Só o admin desconecta o Dropbox." });
  await clearDropbox();
  return json(200, { message: "Dropbox desconectado." });
}
