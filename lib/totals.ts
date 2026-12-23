import { roundMoney } from "@/lib/format";
import type { Sale } from "@/lib/types";

type Priced = { qty: number; unitPrice: number };

export function itemTotal(item: Priced): number {
  return roundMoney(item.qty * item.unitPrice);
}

export function saleGross(sale: { items: Priced[]; digital?: boolean; digitalPrice?: number }): number {
  const items = sale.items.reduce((sum, item) => sum + itemTotal(item), 0);
  const digital = sale.digital && typeof sale.digitalPrice === "number" && Number.isFinite(sale.digitalPrice) ? sale.digitalPrice : 0;
  return roundMoney(items + digital);
}

export function saleTotal(sale: { items: Priced[]; discount: number; digital?: boolean; digitalPrice?: number }): number {
  return roundMoney(Math.max(0, saleGross(sale) - sale.discount));
}

export function saleLocked(sale: Pick<Sale, "items" | "cancelled">): boolean {
  return sale.cancelled === true || sale.items.some((item) => item.stage !== "venda");
}
