import { sealSession, sessionCookie } from "@/lib/server/session";
import { verifyStaff } from "@/lib/server/staff";
import { clientKey, limited, recordFailure } from "@/lib/server/throttle";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { normalizeEmail } from "@/lib/accounts";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const record = parsed.body && typeof parsed.body === "object" ? (parsed.body as { email?: unknown; password?: unknown }) : {};
  const email = normalizeEmail(String(record.email ?? ""));
  const password = String(record.password ?? "");
  const key = clientKey(request, email);
  if (limited(key)) return json(429, { error: "Muitas tentativas. Espere um pouco e tente de novo." });
  const user = await verifyStaff(email, password);
  if (!user) {
    recordFailure(key);
    return json(401, { error: "E-mail ou senha não conferem." });
  }
  const token = await sealSession(user);
  return json(200, { message: "Login feito." }, { "set-cookie": sessionCookie(token, request) });
}
