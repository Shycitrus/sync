import "server-only";

import { randomBytes } from "node:crypto";
import { emailLooksValid, normalizeEmail } from "@/lib/accounts";
import { SEEDED_ADMIN } from "@/lib/server/admin-seed";
import { sql } from "@/lib/server/db";
import { freshSalt, hashPassword, passwordsMatch } from "@/lib/server/password";
import type { SessionUser } from "@/lib/server/session";
import type { Role } from "@/lib/types";

type Staff = SessionUser & { salt: string; hash: string };

type Row = {
  email: string;
  seller_id: string;
  name: string;
  phone: string;
  role: string;
  salt: string;
  hash: string;
};

function isRole(value: string): value is Role {
  return value === "admin" || value === "vendedor" || value === "operador";
}

function fromRow(row: Row): Staff | null {
  if (!isRole(row.role)) return null;
  return {
    email: row.email,
    sellerId: row.seller_id,
    name: row.name,
    phone: row.phone,
    role: row.role,
    salt: row.salt,
    hash: row.hash,
  };
}

async function findRow(email: string): Promise<Staff | null> {
  const rows = await sql<Row>(
    "select email, seller_id, name, phone, role, salt, hash from staff_credentials where email = $1",
    [email],
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

async function insertStaff(person: Staff): Promise<void> {
  await sql(
    `insert into staff_credentials (email, seller_id, name, phone, role, salt, hash)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (email) do nothing`,
    [person.email, person.sellerId, person.name, person.phone, person.role, person.salt, person.hash],
  );
}

export async function verifyStaff(email: string, password: string): Promise<SessionUser | null> {
  const normalized = normalizeEmail(email);
  const row = await findRow(normalized);
  if (row) {
    if (!passwordsMatch(password, row.salt, row.hash)) return null;
    return publicStaff(row);
  }
  if (normalized !== SEEDED_ADMIN.email || !passwordsMatch(password, SEEDED_ADMIN.salt, SEEDED_ADMIN.hash)) return null;
  const seeded: Staff = { ...SEEDED_ADMIN };
  await insertStaff(seeded);
  return publicStaff(seeded);
}

export async function setStaffPassword(email: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const normalized = normalizeEmail(email);
  if (!emailLooksValid(normalized)) return { ok: false, message: "Informe um e-mail válido." };
  if (password.length < 3) return { ok: false, message: "A senha precisa de pelo menos 3 caracteres." };
  const salt = freshSalt();
  const hash = hashPassword(password, salt);
  const row = await findRow(normalized);
  if (row) {
    await sql("update staff_credentials set salt = $1, hash = $2 where email = $3", [salt, hash, normalized]);
    return { ok: true };
  }
  if (normalized !== SEEDED_ADMIN.email) return { ok: false, message: "Não há conta com esse e-mail." };
  await insertStaff({ ...SEEDED_ADMIN, salt, hash });
  return { ok: true };
}

export async function setStaffRole(
  email: string,
  role: Role,
): Promise<{ ok: true; user: SessionUser } | { ok: false; message: string }> {
  const normalized = normalizeEmail(email);
  if (role !== "admin" && role !== "vendedor" && role !== "operador") {
    return { ok: false, message: "Escolha admin, vendedor ou operador." };
  }
  const row = await findRow(normalized);
  if (!row) return { ok: false, message: "Não há conta com esse e-mail." };
  if (row.role === "admin" && role !== "admin") {
    const admins = await sql<{ email: string }>("select email from staff_credentials where role = 'admin'");
    if (admins.length < 2) return { ok: false, message: "O Sync precisa de pelo menos um admin." };
  }
  await sql("update staff_credentials set role = $1 where email = $2", [role, normalized]);
  return { ok: true, user: { ...publicStaff(row), role } };
}

export async function createStaff(input: {
  name: string;
  email: string;
  role: Role;
  password: string;
  phone?: string;
}): Promise<{ ok: true; user: SessionUser } | { ok: false; message: string }> {
  const email = normalizeEmail(input.email);
  if (!emailLooksValid(email)) return { ok: false, message: "Informe um e-mail válido." };
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) return { ok: false, message: "Informe o nome de quem vai usar o Sync." };
  if (input.role !== "admin" && input.role !== "vendedor" && input.role !== "operador") {
    return { ok: false, message: "Escolha admin, vendedor ou operador." };
  }
  if (input.password.length < 3) return { ok: false, message: "A senha precisa de pelo menos 3 caracteres." };
  if (email === SEEDED_ADMIN.email || (await findRow(email))) {
    return { ok: false, message: "Já existe uma conta com esse e-mail." };
  }
  const prefix = input.role === "admin" ? "a" : input.role === "operador" ? "o" : "v";
  const salt = freshSalt();
  const person: Staff = {
    email,
    sellerId: `${prefix}-${randomBytes(4).toString("hex")}`,
    name,
    phone: (input.phone ?? "").trim().slice(0, 40),
    role: input.role,
    salt,
    hash: hashPassword(input.password, salt),
  };
  await insertStaff(person);
  return { ok: true, user: publicStaff(person) };
}

function publicStaff(person: Staff): SessionUser {
  return {
    sellerId: person.sellerId,
    role: person.role,
    email: person.email,
    name: person.name,
    phone: person.phone,
  };
}
