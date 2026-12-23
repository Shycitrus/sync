import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { addUnitGraduate } from "@/lib/server/units";
import type { GraduateDraft } from "@/lib/types";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const body = parsed.body && typeof parsed.body === "object" ? (parsed.body as { unitId?: unknown; graduate?: Partial<GraduateDraft> }) : {};
  const graduate = body.graduate ?? {};
  const result = await addUnitGraduate(session, String(body.unitId ?? ""), {
    name: String(graduate.name ?? ""),
    phone: String(graduate.phone ?? ""),
    email: String(graduate.email ?? ""),
    course: String(graduate.course ?? ""),
    institution: "",
    className: String(graduate.className ?? ""),
    ceremonyOn: "",
    address: String(graduate.address ?? ""),
    city: String(graduate.city ?? ""),
    state: String(graduate.state ?? ""),
    notes: String(graduate.notes ?? ""),
  });
  if (!result.ok) return json(422, { error: result.message });
  return json(200, { graduate: result.graduate });
}
