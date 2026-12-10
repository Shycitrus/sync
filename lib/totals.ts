import { roundMoney } from "@/lib/format";
import type { Sale } from "@/lib/types";

type Priced = { qty: number; unitPrice: number };

export function itemTotal(item: Priced): number {
  return roundMoney(item.qty * item.unitPrice);
}

export function saleGross(sale: { items: Priced[] }): number {
  return roundMoney(sale.items.reduce((sum, item) => sum + itemTotal(item), 0));
}

export function saleTotal(sale: { items: Priced[]; discount: number }): number {
  return roundMoney(Math.max(0, saleGross(sale) - sale.discount));
}

export function saleLocked(sale: Pick<Sale, "items">): boolean {
  return sale.items.some((item) => item.stage !== "venda");
}
