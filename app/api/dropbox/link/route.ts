import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { cleanDropboxPath, createDropboxLink } from "@/lib/server/dropbox-api";
import { LinkError } from "@/lib/dropbox";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const path = cleanDropboxPath(String((parsed.body as { path?: unknown })?.path ?? ""));
  if (path === null || path === "") return json(400, { error: "Escolha uma pasta ou um arquivo." });
  try {
    const url = await createDropboxLink(path);
    return json(200, { url });
  } catch (error) {
    const message = error instanceof LinkError ? error.message : "Não foi possível criar o link.";
    return json(422, { error: message });
  }
}
