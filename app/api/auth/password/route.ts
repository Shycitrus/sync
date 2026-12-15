import { normalizeEmail } from "@/lib/accounts";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { readSession } from "@/lib/server/session";
import { setStaffPassword, verifyStaff } from "@/lib/server/staff";
import { clientKey, limited, recordFailure } from "@/lib/server/throttle";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const record =
    parsed.body && typeof parsed.body === "object"
      ? (parsed.body as { email?: unknown; password?: unknown; currentPassword?: unknown })
      : {};
  const email = normalizeEmail(String(record.email ?? ""));
  const password = String(record.password ?? "");
  const currentPassword = String(record.currentPassword ?? "");
  const session = await readSession(request);
  const admin = session?.role === "admin";
  if (!admin) {
    const key = clientKey(request, `reset:${email}`);
    if (limited(key)) return json(429, { error: "Muitas tentativas. Espere um pouco e tente de novo." });
    if (!currentPassword) return json(403, { error: "Informe a senha atual." });
    const owner = await verifyStaff(email, currentPassword);
    if (!owner) {
      recordFailure(key);
      return json(401, { error: "A senha atual não confere." });
    }
  }
  const saved = await setStaffPassword(email, password);
  if (!saved.ok) return json(400, { error: saved.message });
  return json(200, { message: "Senha redefinida." });
}
