const SHARE_HOSTS = new Set(["dropbox.com", "www.dropbox.com"]);
const REDIRECT_HOSTS = new Set([
  "dropbox.com",
  "www.dropbox.com",
  "dl.dropbox.com",
  "dl.dropboxusercontent.com",
  "uc.dropboxusercontent.com",
]);

const SHARE_PATH = /^\/(s|sh|scl\/fi|scl\/fo)\/[A-Za-z0-9_-]+/;

export class LinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkError";
  }
}

function rejectPort(url: URL) {
  if (url.port && url.port !== "443") {
    throw new LinkError("O link do Dropbox usa uma porta que não aceitamos.");
  }
}

export function directDropboxUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new LinkError("Esse link do Dropbox não é um endereço válido.");
  }
  if (url.protocol !== "https:") {
    throw new LinkError("O link do Dropbox precisa começar com https://.");
  }
  if (url.username || url.password) {
    throw new LinkError("O link do Dropbox não pode trazer usuário ou senha.");
  }
  rejectPort(url);
  if (!SHARE_HOSTS.has(url.hostname)) {
    throw new LinkError(
      "Cole um link do Dropbox (dropbox.com), compartilhado com qualquer pessoa.",
    );
  }
  if (!SHARE_PATH.test(url.pathname)) {
    throw new LinkError(
      "Esse não parece um link de compartilhamento do Dropbox. Use Compartilhar e copie o link da pasta ou do arquivo.",
    );
  }
  url.hostname = "www.dropbox.com";
  url.port = "";
  url.hash = "";
  url.searchParams.set("dl", "1");
  return url;
}

export function assertDropboxRedirect(from: URL, location: string): URL {
  let next: URL;
  try {
    next = new URL(location, from);
  } catch {
    throw new LinkError("O Dropbox respondeu com um redirecionamento inválido.");
  }
  if (next.protocol !== "https:" || next.username || next.password) {
    throw new LinkError("O Dropbox redirecionou para fora do serviço. O arquivo não foi baixado.");
  }
  rejectPort(next);
  if (!REDIRECT_HOSTS.has(next.hostname)) {
    throw new LinkError("O Dropbox redirecionou para fora do serviço. O arquivo não foi baixado.");
  }
  next.hash = "";
  return next;
}

export function safeFilename(raw: string, fallback: string): string {
  const base = raw.split(/[/\\]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 80);
  if (!cleaned) return fallback;
  return cleaned;
}

export function filenameFromHeader(header: string | null, url: URL): string {
  if (header) {
    const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(header);
    if (star?.[1]) {
      try {
        const name = safeFilename(decodeURIComponent(star[1].trim()), "");
        if (name) return name;
      } catch {
        // The header was not valid percent-encoding. Try the plain filename.
      }
    }
    const quoted = /filename\s*=\s*"([^"]+)"/i.exec(header);
    const plain = quoted ?? /filename\s*=\s*([^;]+)/i.exec(header);
    if (plain?.[1]) {
      const name = safeFilename(plain[1].trim(), "");
      if (name) return name;
    }
  }
  const fromPath = safeFilename(decodeURIComponent(url.pathname.split("/").pop() ?? ""), "");
  return fromPath || "arquivo-dropbox";
}
