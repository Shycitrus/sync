import type { Account, Role, Seller } from "@/lib/types";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  vendedor: "Vendedor",
  operador: "Operador",
};

const ADMIN = {
  sellerId: "a0",
  name: "Pedro Bernardi",
  email: "pedrobernardi01@hotmail.com",
  role: "admin" as const,
  phone: "",
  salt: "prumo-pedro",
  hash: "d3b4c618e80c4b9fcda29f54cece3b90",
};

export function sampleAccounts(): Account[] {
  return [
    {
      id: `c-${ADMIN.sellerId}`,
      sellerId: ADMIN.sellerId,
      email: ADMIN.email,
      salt: ADMIN.salt,
      hash: ADMIN.hash,
    },
  ];
}

export function sampleSellers(): Seller[] {
  return [{ id: ADMIN.sellerId, name: ADMIN.name, phone: ADMIN.phone, role: ADMIN.role }];
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}
