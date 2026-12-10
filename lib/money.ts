import { CHANNELS } from "@/lib/catalog";
import { roundMoney } from "@/lib/format";
import type { Order } from "@/lib/types";

export function merchandise(order: Order): number {
  return roundMoney(
    order.items.reduce((sum, item) => sum + item.price * item.qty, 0),
  );
}

export function orderTotal(order: Order): number {
  return roundMoney(merchandise(order) + order.shipping);
}

export function orderCost(order: Order): number {
  return roundMoney(
    order.items.reduce((sum, item) => sum + item.cost * item.qty, 0),
  );
}

export function orderFee(order: Order): number {
  return roundMoney(merchandise(order) * CHANNELS[order.channel].fee);
}

export function orderMargin(order: Order): number {
  return roundMoney(merchandise(order) - orderCost(order) - orderFee(order));
}
