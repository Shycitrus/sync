import { readSession } from "@/lib/server/session";
import { json, refusedCrossSite } from "@/lib/server/http";
import { readOperation, visibleOperation, writeOperation } from "@/lib/server/operation";
import type { State } from "@/lib/types";

const BODY_CAP = 2_000_000;

function isState(value: unknown): value is State {
  if (!value || typeof value !== "object") return false;
  const state = value as State;
  return (
    Array.isArray(state.graduates) &&
    Array.isArray(state.sales) &&
    Array.isArray(state.visits) &&
    Array.isArray(state.montages) &&
    Array.isArray(state.sellers) &&
    typeof state.seq === "number" &&
    typeof state.saleSeq === "number"
  );
}

export async function GET(request: Request) {
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const state = await readOperation();
  if (!state) return json(200, { empty: true, state: null });
  return json(200, { empty: false, state: visibleOperation(state, session) });
}

export async function PUT(request: Request) {
  if (refusedCrossSite(request)) return json(403, { error: "Esse pedido não partiu do Sync." });
  const session = await readSession(request);
  if (!session) return json(401, { error: "Entre de novo." });
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > BODY_CAP) return json(413, { error: "A operação está grande demais." });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: "Não entendi a operação." });
  }
  const state = payload && typeof payload === "object" && "state" in payload ? (payload as { state: unknown }).state : null;
  if (!isState(state)) return json(400, { error: "A operação enviada está incompleta." });
  try {
    const saved = await writeOperation(state, session);
    return json(200, { state: visibleOperation(saved, session) });
  } catch {
    return json(500, { error: "Não foi possível guardar a operação." });
  }
}
