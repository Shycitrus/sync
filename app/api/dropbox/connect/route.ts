import { randomBytes } from "node:crypto";
import { readSession } from "@/lib/server/session";
import { authorizeUrl, dropboxConfigured } from "@/lib/server/dropbox-api";

function cookieSecure(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

export async function GET(request: Request) {
  const session = await readSession(request);
  if (!session) return Response.redirect(new URL("/", request.url));
  if (session.role !== "admin" || !dropboxConfigured()) {
    return Response.redirect(new URL("/?dropbox=indisponivel", request.url));
  }
  const state = randomBytes(16).toString("hex");
  const secure = cookieSecure(request) ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl(state),
      "Set-Cookie": `dropbox_oauth=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure}`,
      "Cache-Control": "no-store",
    },
  });
}
