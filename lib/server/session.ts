import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "@/lib/server/db";
import type { Role } from "@/lib/types";

export type SessionUser = {
  sellerId: string;
  role: Role;
  email: string;
  name: string;
  phone: string;
};

const COOKIE = "sync_session";
const MAX_AGE = 60 * 60 * 24 * 14;

function isRole(value: unknown): value is Role {
  return value === "admin" || value === "vendedor" || value === "operador";
}

export async function sessionSecret(): Promise<string> {
  return sessionKey();
}

async function sessionKey(): Promise<string> {
  const existing = await sql<{ secret: string }>("select secret from app_secret where id = $1", ["session"]);
  if (existing[0]?.secret) return existing[0].secret;
  const secret = randomBytes(32).toString("hex");
  await sql("insert into app_secret (id, secret) values ($1, $2) on conflict (id) do nothing", ["session", secret]);
  const stored = await sql<{ secret: string }>("select secret from app_secret where id = $1", ["session"]);
  if (!stored[0]?.secret) throw new Error("Não foi possível guardar a chave da sessão.");
  return stored[0].secret;
}

function same(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function sealSession(user: SessionUser): Promise<string> {
  const key = await sessionKey();
  const body = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + MAX_AGE * 1000 }),
  ).toString("base64url");
  const mac = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export async function readSession(request: Request): Promise<SessionUser | null> {
  const token = readCookie(request.headers.get("cookie") ?? "", COOKIE);
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const key = await sessionKey();
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  if (!same(expected, mac)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<SessionUser> & { exp?: number };
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    if (!isRole(parsed.role) || typeof parsed.sellerId !== "string" || typeof parsed.email !== "string") return null;
    return {
      sellerId: parsed.sellerId,
      role: parsed.role,
      email: parsed.email,
      name: typeof parsed.name === "string" ? parsed.name : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
    };
  } catch {
    return null;
  }
}

export function sessionCookie(token: string, request: Request): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

function cookieSecure(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

function readCookie(header: string, name: string): string {
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    return decodeURIComponent(trimmed.slice(name.length + 1));
  }
  return "";
}
