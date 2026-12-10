import {
  LinkError,
  assertDropboxRedirect,
  directDropboxUrl,
  filenameFromHeader,
} from "@/lib/dropbox";

const PER_FILE = 40 * 1024 * 1024;

async function readLimited(response: Response, max: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) throw new LinkError("O Dropbox não entregou o arquivo.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > max) {
        throw new LinkError("O arquivo do Dropbox passa de 40 MB.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function fetchDropboxFile(
  input: string,
): Promise<{ filename: string; bytes: Uint8Array }> {
  let current = directDropboxUrl(input);
  for (let hop = 0; hop < 4; hop += 1) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
        headers: { Accept: "*/*" },
      });
    } catch {
      throw new LinkError("O Dropbox não respondeu a tempo. Tente o ZIP de novo.");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new LinkError("O Dropbox não entregou o arquivo.");
      await response.body?.cancel();
      current = assertDropboxRedirect(current, location);
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      throw new LinkError(
        "O Dropbox recusou esse link. Compartilhe de novo com qualquer pessoa que tiver o link.",
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new LinkError("O Dropbox não entregou esse arquivo.");
    }
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (type.includes("text/html")) {
      await response.body?.cancel();
      throw new LinkError(
        "Esse link abre uma página do Dropbox, não o arquivo. Compartilhe com qualquer pessoa e cole o link de novo.",
      );
    }
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > PER_FILE) {
      await response.body?.cancel();
      throw new LinkError("O arquivo do Dropbox passa de 40 MB.");
    }
    const bytes = await readLimited(response, PER_FILE);
    if (bytes.byteLength === 0) {
      throw new LinkError("O Dropbox devolveu um arquivo vazio.");
    }
    return {
      filename: filenameFromHeader(response.headers.get("content-disposition"), current),
      bytes,
    };
  }
  throw new LinkError("O Dropbox redirecionou vezes demais.");
}
