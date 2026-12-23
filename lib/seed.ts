import { sampleAccounts, sampleSellers } from "@/lib/accounts";
import { defaultClauses, emptyPriceBook } from "@/lib/prices";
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
    prices: emptyPriceBook(),
    clauses: defaultClauses(),
    groups: [],
    units: [],
    albums: [],
    stockBatches: [],
    stockMovements: [],
    installments: [],
    ledgerEntries: [],
    settlements: [],
    settlementLines: [],
    tickets: [],
    ticketEvents: [],
  };
}
