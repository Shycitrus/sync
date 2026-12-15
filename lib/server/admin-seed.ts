import "server-only";

import { sampleAccounts, sampleSellers } from "@/lib/accounts";

const profile = sampleSellers()[0];
const account = sampleAccounts()[0];

export const SEEDED_ADMIN = {
  sellerId: profile.id,
  name: profile.name,
  phone: profile.phone,
  role: profile.role,
  email: account.email,
  salt: "prumo-pedro",
  hash: "d3b4c618e80c4b9fcda29f54cece3b90",
};
