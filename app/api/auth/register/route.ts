import { readSession, sealSession, sessionCookie } from "@/lib/server/session";
import { createStaff } from "@/lib/server/staff";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import type { Role } from "@/lib/types";

function roleOf(value: unknown): Role | null {
  return value === "admin" || value === "vendedor" || value === "operador" ? value : null;
}

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const record =
    parsed.body && typeof parsed.body === "object"
      ? (parsed.body as { name?: unknown; email?: unknown; role?: unknown; password?: unknown; phone?: unknown })
      : {};
  const role = roleOf(record.role);
  if (!role) return json(400, { error: "Escolha admin, vendedor ou operador." });
  const session = await readSession(request);
  if (role === "admin" && session?.role !== "admin") {
    return json(403, { error: "Só um admin cria outra conta de admin." });
  }
  if (session && session.role !== "admin") {
    return json(403, { error: "Só o admin cria conta para outra pessoa." });
  }
  const created = await createStaff({
    name: String(record.name ?? ""),
    email: String(record.email ?? ""),
    role,
    password: String(record.password ?? ""),
    phone: String(record.phone ?? ""),
  });
  if (!created.ok) return json(400, { error: created.message });
  const headers: HeadersInit = {};
  if (!session) headers["set-cookie"] = sessionCookie(await sealSession(created.user), request);
  return json(200, { message: `Conta de ${created.user.name} criada.`, ...created.user }, headers);
}
