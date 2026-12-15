import "server-only";

const hits = new Map<string, { count: number; reset: number }>();
const WINDOW = 15 * 60 * 1000;
const LIMIT = 8;

function bucket(key: string): { count: number; reset: number } {
  const now = Date.now();
  if (hits.size > 2000) {
    for (const [entry, value] of hits) {
      if (value.reset < now) hits.delete(entry);
    }
  }
  const current = hits.get(key);
  if (!current || current.reset < now) {
    const next = { count: 0, reset: now + WINDOW };
    hits.set(key, next);
    return next;
  }
  return current;
}

export function limited(key: string): boolean {
  return bucket(key).count >= LIMIT;
}

export function recordFailure(key: string): void {
  bucket(key).count += 1;
}

export function clientKey(request: Request, email: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return `${forwarded || "local"}:${email}`;
}
