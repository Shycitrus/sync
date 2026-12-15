import { sampleAccounts, sampleSellers } from "@/lib/accounts";
import type { State } from "@/lib/types";

export function createSeed(today: string): State {
  void today;
  return {
    seq: 1,
    saleSeq: 1000,
    sellers: sampleSellers(),
    graduates: [],
    sales: [],
    visits: [],
    montages: [],
    accounts: sampleAccounts(),
  };
}
