import type { Account, Role, Seller } from "@/lib/types";

export const SAMPLE_PASSWORD = "123";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  vendedor: "Vendedor",
  operador: "Operador",
};

type SampleLogin = {
  sellerId: string;
  name: string;
  email: string;
  role: Role;
  phone: string;
  salt: string;
  hash: string;
};

const SAMPLE_LOGINS: SampleLogin[] = [
  {
    sellerId: "a0",
    name: "Pedro Bernardi",
    email: "pedrobernardi01@hotmail.com",
    role: "admin",
    phone: "(11) 97000-1000",
    salt: "prumo-pedro",
    hash: "d3b4c618e80c4b9fcda29f54cece3b90",
  },
  {
    sellerId: "a1",
    name: "Lívia Prado",
    email: "livia.prado@prumo.example",
    role: "admin",
    phone: "(11) 97000-1001",
    salt: "prumo-livia",
    hash: "f1f1fcb145d95ed02300fd3d29d502e3",
  },
  {
    sellerId: "a2",
    name: "André Vasques",
    email: "andre.vasques@prumo.example",
    role: "admin",
    phone: "(11) 97000-1002",
    salt: "prumo-andre",
    hash: "078d70e29a423b6c3c6bd3f4238e932a",
  },
  {
    sellerId: "v1",
    name: "Camila Rocha",
    email: "camila.rocha@prumo.example",
    role: "vendedor",
    phone: "(11) 98001-1001",
    salt: "prumo-camila",
    hash: "aaa0d575fc2cf51faa1c62bab08bb7df",
  },
  {
    sellerId: "v2",
    name: "Diego Martins",
    email: "diego.martins@prumo.example",
    role: "vendedor",
    phone: "(11) 98002-1002",
    salt: "prumo-diego",
    hash: "05f3955fe1d51f3d842d2518807e5dd3",
  },
  {
    sellerId: "v3",
    name: "Helena Pires",
    email: "helena.pires@prumo.example",
    role: "vendedor",
    phone: "(11) 98003-1003",
    salt: "prumo-helena",
    hash: "17d7a7bc77394535b2ecf8f8f779c3df",
  },
  {
    sellerId: "o1",
    name: "Renata Costa",
    email: "renata.costa@prumo.example",
    role: "operador",
    phone: "(11) 98004-1004",
    salt: "prumo-renata",
    hash: "dca90d53d2045005b8d8aecd10e1173d",
  },
];

export function sampleLogins(): SampleLogin[] {
  return SAMPLE_LOGINS;
}

export function sampleAccounts(): Account[] {
  return SAMPLE_LOGINS.map((login) => ({
    id: `c-${login.sellerId}`,
    sellerId: login.sellerId,
    email: login.email,
    salt: login.salt,
    hash: login.hash,
  }));
}

export function sampleSellers(): Seller[] {
  return SAMPLE_LOGINS.map((login) => ({
    id: login.sellerId,
    name: login.name,
    phone: login.phone,
    role: login.role,
  }));
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}
