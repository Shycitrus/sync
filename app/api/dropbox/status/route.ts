import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/http";
import { dropboxConfigured, dropboxConnected } from "@/lib/server/dropbox-api";

export async function GET(request: Request) {
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const configured = dropboxConfigured();
  const connected = configured ? await dropboxConnected() : false;
  return json(200, { configured, connected, admin: session.role === "admin" });
}
