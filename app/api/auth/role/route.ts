import { normalizeEmail } from "@/lib/accounts";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { readSession } from "@/lib/server/session";
import { setStaffRole } from "@/lib/server/staff";
import type { Role } from "@/lib/types";

function roleOf(value: unknown): Role | null {
  return value === "admin" || value === "vendedor" || value === "operador" ? value : null;
}

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (session?.role !== "admin") return json(403, { error: "Só o admin muda o tipo de conta." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const record =
    parsed.body && typeof parsed.body === "object" ? (parsed.body as { email?: unknown; role?: unknown }) : {};
  const role = roleOf(record.role);
  if (!role) return json(400, { error: "Escolha admin, vendedor ou operador." });
  const saved = await setStaffRole(normalizeEmail(String(record.email ?? "")), role);
  if (!saved.ok) return json(400, { error: saved.message });
  return json(200, { message: role === "admin" ? "Perfil marcado como admin." : "Tipo de conta atualizado.", ...saved.user });
}
