import "server-only";

import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const ITERATIONS = 20_000;

export function hashPassword(password: string, salt: string): string {
  return pbkdf2Sync(password, salt, ITERATIONS, 16, "sha256").toString("hex");
}

export function passwordsMatch(password: string, salt: string, hash: string): boolean {
  const next = hashPassword(password, salt);
  const left = Buffer.from(next);
  const right = Buffer.from(hash);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function freshSalt(): string {
  return randomBytes(16).toString("hex");
}
