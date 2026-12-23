import { readSession } from "@/lib/server/session";
import { json, refusedCrossSite } from "@/lib/server/http";
import { importUnitGraduates } from "@/lib/server/units";
import { parseCsv, parseXlsx, rowsFromTable } from "@/lib/unit-import";
import type { GraduateDraft } from "@/lib/types";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const form = await request.formData().catch(() => null);
  const unitId = String(form?.get("unitId") ?? "");
  const file = form?.get("file");
  if (!(file instanceof File)) return json(400, { error: "Envie a planilha." });
  if (file.size > 2_000_000) return json(413, { error: "A planilha passa de 2 MB." });
  try {
    const name = file.name.toLocaleLowerCase("pt-BR");
    const table = name.endsWith(".xlsx")
      ? await parseXlsx(new Uint8Array(await file.arrayBuffer()))
      : parseCsv(await file.text());
    const parsed = rowsFromTable(table);
    const drafts = parsed.rows.map((row) => ({
      line: row.line,
      draft: {
        name: row.name ?? "",
        phone: row.phone ?? "",
        email: row.email ?? "",
        course: row.course ?? "",
        institution: "",
        className: row.className ?? "",
        ceremonyOn: "",
        address: row.address ?? "",
        city: row.city ?? "",
        state: row.state ?? "",
        notes: "",
      } satisfies GraduateDraft,
    }));
    const result = await importUnitGraduates(session, unitId, drafts, parsed.errors);
    if (!result.ok) return json(422, { error: result.message });
    return json(200, { count: result.count });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível ler a planilha.";
    return json(422, { error: message });
  }
}
