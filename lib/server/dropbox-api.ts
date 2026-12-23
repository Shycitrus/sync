import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import JSZip from "jszip";
import { LinkError, safeFilename } from "@/lib/dropbox";
import { sql } from "@/lib/server/db";
import { sessionSecret } from "@/lib/server/session";

export const DROPBOX_REDIRECT = "https://sync-shycitrus.vercel.app/api/dropbox/callback";
const SCOPES = "files.metadata.read files.content.read sharing.read sharing.write";
const FILE_CAP = 40 * 1024 * 1024;
const TOTAL_CAP = 80 * 1024 * 1024;
const IMAGE = /\.(jpe?g|png|webp)$/i;

type TokenCache = { access: string; until: number };

const cache = globalThis as unknown as { dropboxToken?: TokenCache };

export function dropboxConfigured(): boolean {
  return Boolean(process.env.DROPBOX_APP_KEY?.trim() && process.env.DROPBOX_APP_SECRET?.trim());
}

export function dropboxRedirect(): string {
  return process.env.DROPBOX_REDIRECT_URI?.trim() || DROPBOX_REDIRECT;
}

function appKey(): string {
  return process.env.DROPBOX_APP_KEY?.trim() ?? "";
}

function appSecret(): string {
  return process.env.DROPBOX_APP_SECRET?.trim() ?? "";
}

export function authorizeUrl(state: string): string {
  const url = new URL("https://www.dropbox.com/oauth2/authorize");
  url.searchParams.set("client_id", appKey());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("token_access_type", "offline");
  url.searchParams.set("redirect_uri", dropboxRedirect());
  url.searchParams.set("state", state);
  url.searchParams.set("scope", SCOPES);
  return url.toString();
}

export function cleanDropboxPath(value: string): string | null {
  const path = value.trim();
  if (path === "" || path === "/") return "";
  if (!path.startsWith("/") || path.includes("..") || path.length > 500 || path.includes("\\")) return null;
  return path.replace(/\/+$/, "");
}

async function seal(plain: string): Promise<string> {
  const key = createHash("sha256").update(await sessionSecret()).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

async function open(sealed: string): Promise<string> {
  const [ivText, tagText, dataText] = sealed.split(".");
  if (!ivText || !tagText || !dataText) throw new LinkError("A conexão do Dropbox precisa ser feita de novo.");
  const key = createHash("sha256").update(await sessionSecret()).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}

export async function dropboxConnected(): Promise<boolean> {
  const rows = await sql<{ id: string }>("select id from dropbox_account where id = $1", ["studio"]);
  return Boolean(rows[0]);
}

export async function saveDropboxRefresh(refreshToken: string, connectedBy: string): Promise<void> {
  const sealed = await seal(refreshToken);
  await sql(
    `insert into dropbox_account (id, refresh_token, connected_by, connected_at)
     values ($1, $2, $3, now())
     on conflict (id) do update set refresh_token = excluded.refresh_token, connected_by = excluded.connected_by, connected_at = now()`,
    ["studio", sealed, connectedBy],
  );
  cache.dropboxToken = undefined;
}

export async function clearDropbox(): Promise<void> {
  await sql("delete from dropbox_account where id = $1", ["studio"]);
  cache.dropboxToken = undefined;
}

export async function exchangeDropboxCode(code: string): Promise<string> {
  const body = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    redirect_uri: dropboxRedirect(),
    client_id: appKey(),
    client_secret: appSecret(),
  });
  const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json().catch(() => null)) as { refresh_token?: string; error_description?: string } | null;
  if (!response.ok || !data?.refresh_token) {
    throw new LinkError("O Dropbox não autorizou a conexão. Tente de novo.");
  }
  return data.refresh_token;
}

async function accessToken(): Promise<string> {
  if (!dropboxConfigured()) throw new LinkError("A conexão com o Dropbox ainda não está configurada.");
  if (cache.dropboxToken && cache.dropboxToken.until > Date.now() + 30_000) return cache.dropboxToken.access;
  const rows = await sql<{ refresh_token: string }>("select refresh_token from dropbox_account where id = $1", ["studio"]);
  if (!rows[0]) throw new LinkError("O Dropbox ainda não foi conectado.");
  const refresh = await open(rows[0].refresh_token);
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: appKey(),
    client_secret: appSecret(),
  });
  const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!response.ok || !data?.access_token) throw new LinkError("O Dropbox recusou a conexão. O admin precisa conectar de novo.");
  cache.dropboxToken = {
    access: data.access_token,
    until: Date.now() + Math.max(60, data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

function apiArg(value: object): string {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

async function rpc<T>(path: string, body: object): Promise<T> {
  const token = await accessToken();
  const response = await fetch(`https://api.dropboxapi.com/2/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as T & { error_summary?: string };
  if (!response.ok) throw new LinkError(dropboxMessage(data?.error_summary));
  return data;
}

function dropboxMessage(summary: string | undefined): string {
  if (summary?.includes("not_found")) return "Essa pasta não está no Dropbox conectado.";
  if (summary?.includes("expired_access_token") || summary?.includes("invalid_access_token")) {
    return "O Dropbox recusou a conexão. O admin precisa conectar de novo.";
  }
  return "O Dropbox não concluiu esse pedido.";
}

export type DropboxEntry = { name: string; path: string; kind: "folder" | "file" };

export async function listDropboxFolder(path: string): Promise<DropboxEntry[]> {
  const entries: DropboxEntry[] = [];
  let cursor = "";
  let more = true;
  let first = true;
  while (more) {
    const page = first
      ? await rpc<{ entries: { ".tag": string; name: string; path_display?: string }[]; cursor: string; has_more: boolean }>(
          "files/list_folder",
          { path, recursive: false },
        )
      : await rpc<{ entries: { ".tag": string; name: string; path_display?: string }[]; cursor: string; has_more: boolean }>(
          "files/list_folder/continue",
          { cursor },
        );
    first = false;
    for (const entry of page.entries) {
      if (entry[".tag"] !== "folder" && entry[".tag"] !== "file") continue;
      entries.push({
        name: entry.name,
        path: entry.path_display || `${path}/${entry.name}`,
        kind: entry[".tag"] === "folder" ? "folder" : "file",
      });
    }
    cursor = page.cursor;
    more = page.has_more;
    if (entries.length > 2000) break;
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

async function downloadPath(path: string): Promise<{ bytes: Uint8Array; name: string }> {
  const token = await accessToken();
  const response = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Dropbox-API-Arg": apiArg({ path }) },
  });
  if (!response.ok) throw new LinkError("O Dropbox não entregou esse arquivo.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > FILE_CAP) throw new LinkError("O arquivo do Dropbox passa de 40 MB.");
  const meta = response.headers.get("dropbox-api-result");
  let name = path.split("/").pop() || "arquivo";
  if (meta) {
    try {
      const parsed = JSON.parse(meta) as { name?: string };
      if (parsed.name) name = parsed.name;
    } catch {
      // The file name stays the last part of the path.
    }
  }
  return { bytes, name: safeFilename(name, "arquivo") };
}

export async function createDropboxLink(path: string): Promise<string> {
  try {
    const created = await rpc<{ url: string }>("sharing/create_shared_link_with_settings", {
      path,
      settings: {
        access: { ".tag": "viewer" },
        allow_download: true,
        audience: { ".tag": "no_one" },
      },
    });
    if (created.url) return created.url;
  } catch (error) {
    const existing = await rpc<{ links: { url: string }[] }>("sharing/list_shared_links", { path, direct_only: true }).catch(() => null);
    const url = existing?.links[0]?.url;
    if (url) return url;
    throw error;
  }
  throw new LinkError("O Dropbox não criou o link.");
}

export async function downloadDropboxLink(url: string): Promise<{ bytes: Uint8Array; filename: string } | null> {
  if (!(await dropboxConnected()) || !dropboxConfigured()) return null;
  const token = await accessToken();
  const response = await fetch("https://content.dropboxapi.com/2/sharing/get_shared_link_file", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Dropbox-API-Arg": apiArg({ url }) },
  });
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > FILE_CAP) return null;
  const meta = response.headers.get("dropbox-api-result");
  let filename = "arquivo-dropbox";
  if (meta) {
    try {
      const parsed = JSON.parse(meta) as { name?: string; ".tag"?: string };
      if (parsed.name) filename = safeFilename(parsed.name, filename);
      if (parsed[".tag"] === "folder" && !filename.toLowerCase().endsWith(".zip")) filename = `${filename}.zip`;
    } catch {
      // Keep the fallback name.
    }
  }
  return { bytes, filename };
}

export async function zipDropboxPhotos(path: string): Promise<Uint8Array> {
  const entries = path && IMAGE.test(path) ? [{ name: path.split("/").pop() || "foto.jpg", path, kind: "file" as const }] : await listDropboxFolder(path);
  const zip = new JSZip();
  let total = 0;
  let count = 0;
  for (const entry of entries) {
    if (entry.kind !== "file" || !IMAGE.test(entry.name)) continue;
    const file = await downloadPath(entry.path);
    total += file.bytes.byteLength;
    if (total > TOTAL_CAP) throw new LinkError("As fotos dessa pasta passam de 80 MB.");
    zip.file(file.name, file.bytes);
    count += 1;
    if (count >= 200) break;
  }
  if (count === 0) throw new LinkError("Essa pasta não tem JPG, PNG ou WebP.");
  return zip.generateAsync({ type: "uint8array" });
}
