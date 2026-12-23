import { homeFor } from "@/lib/access";
import { readSession } from "@/lib/server/session";
import { exchangeDropboxCode, saveDropboxRefresh } from "@/lib/server/dropbox-api";

function readCookie(header: string, name: string): string {
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    return decodeURIComponent(trimmed.slice(name.length + 1));
  }
  return "";
}

function cookieSecure(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const session = await readSession(request);
  const home = session ? homeFor(session.role) : "/";
  const fail = new URL(`${home}?dropbox=erro`, request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  const expected = readCookie(request.headers.get("cookie") ?? "", "dropbox_oauth");
  const secure = cookieSecure(request) ? "; Secure" : "";
  const clear = `dropbox_oauth=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
  if (!session || session.role !== "admin" || !code || !state || state !== expected) {
    return new Response(null, { status: 302, headers: { Location: fail.toString(), "Set-Cookie": clear } });
  }
  try {
    const refresh = await exchangeDropboxCode(code);
    await saveDropboxRefresh(refresh, session.sellerId);
    const ok = new URL(`${home}?dropbox=ligado`, request.url);
    return new Response(null, { status: 302, headers: { Location: ok.toString(), "Set-Cookie": clear } });
  } catch {
    return new Response(null, { status: 302, headers: { Location: fail.toString(), "Set-Cookie": clear } });
  }
}
