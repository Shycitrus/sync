import { readSession } from "@/lib/server/session";
import { json, readBody, refusedCrossSite } from "@/lib/server/http";
import { cleanDropboxPath, zipDropboxPhotos } from "@/lib/server/dropbox-api";
import { LinkError } from "@/lib/dropbox";

export async function POST(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const parsed = await readBody(request);
  if ("error" in parsed) return parsed.error;
  const path = cleanDropboxPath(String((parsed.body as { path?: unknown })?.path ?? ""));
  if (path === null) return json(400, { error: "Essa pasta do Dropbox não é válida." });
  try {
    const bytes = await zipDropboxPhotos(path);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="dropbox.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof LinkError ? error.message : "Não foi possível puxar as fotos.";
    return json(422, { error: message });
  }
}
