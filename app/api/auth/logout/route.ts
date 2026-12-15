import { clearSessionCookie } from "@/lib/server/session";
import { json, refusedCrossSite } from "@/lib/server/http";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  return json(200, { message: "Saiu da conta." }, { "set-cookie": clearSessionCookie(request) });
}
