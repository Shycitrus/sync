import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/http";

export async function GET(request: Request) {
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  return json(200, session);
}
