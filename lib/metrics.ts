import { CHANNEL_ORDER, QUEUE } from "@/lib/catalog";
import { addDays } from "@/lib/dates";
import { orderMargin, orderTotal } from "@/lib/money";
import type { Channel, Order, Product, State } from "@/lib/types";

export type Period = {
  revenue: number;
  orders: number;
  margin: number;
  ticket: number;
};

function activeBetween(state: State, start: string, end: string): Order[] {
  return state.orders.filter(
    (order) =>
      order.status !== "cancelado" &&
      order.createdOn >= start &&
      order.createdOn <= end,
  );
}

export function periodStats(state: State, start: string, end: string): Period {
  const rows = activeBetween(state, start, end);
  const revenue = rows.reduce((sum, order) => sum + orderTotal(order), 0);
  const margin = rows.reduce((sum, order) => sum + orderMargin(order), 0);
  return {
    revenue,
    orders: rows.length,
    margin,
    ticket: rows.length ? revenue / rows.length : 0,
  };
}

export function isLowStock(product: Product): boolean {
  return product.stock <= product.minStock;
}

export function suggestBuy(product: Product): number {
  const target = product.minStock * 2;
  return Math.max(0, target - product.stock);
}

export type Dashboard = {
  today: string;
  current: Period;
  previous: Period;
  days: { date: string; revenue: number }[];
  channels: { channel: Channel; orders: number; revenue: number }[];
  topProducts: { name: string; qty: number; revenue: number }[];
  queue: Order[];
  lowStock: Product[];
  openReceivables: number;
  overdueReceivables: number;
  openPayables: number;
  dueToday: number;
};

export function buildDashboard(state: State, today: string): Dashboard {
  const start = addDays(today, -29);
  const previous = periodStats(state, addDays(today, -59), addDays(today, -30));
  const current = periodStats(state, start, today);
  const recent = activeBetween(state, start, today);

  const days = Array.from({ length: 14 }, (_, index) => {
    const date = addDays(today, -13 + index);
    const revenue = state.orders
      .filter(
        (order) => order.status !== "cancelado" && order.createdOn === date,
      )
      .reduce((sum, order) => sum + orderTotal(order), 0);
    return { date, revenue };
  });

  const channels = CHANNEL_ORDER.map((channel) => {
    const rows = recent.filter((order) => order.channel === channel);
    return {
      channel,
      orders: rows.length,
      revenue: rows.reduce((sum, order) => sum + orderTotal(order), 0),
    };
  }).filter((row) => row.orders > 0);

  const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const order of recent) {
    for (const item of order.items) {
      const currentRow = productMap.get(item.productId) ?? {
        name: item.name,
        qty: 0,
        revenue: 0,
      };
      currentRow.qty += item.qty;
      currentRow.revenue += item.price * item.qty;
      productMap.set(item.productId, currentRow);
    }
  }
  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 4);

  const queue = state.orders
    .filter((order) => QUEUE.includes(order.status))
    .sort((a, b) => (a.createdOn < b.createdOn ? 1 : -1));

  const lowStock = state.products
    .filter(isLowStock)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, "pt-BR"));

  const openReceivables = state.receivables
    .filter((item) => item.status === "aberto")
    .reduce((sum, item) => sum + item.amount, 0);
  const overdueReceivables = state.receivables
    .filter((item) => item.status === "aberto" && item.dueOn < today)
    .reduce((sum, item) => sum + item.amount, 0);
  const openPayables = state.payables
    .filter((item) => item.status === "aberto")
    .reduce((sum, item) => sum + item.amount, 0);
  const dueToday =
    state.receivables
      .filter((item) => item.status === "aberto" && item.dueOn <= today)
      .reduce((sum, item) => sum + item.amount, 0) +
    state.payables
      .filter((item) => item.status === "aberto" && item.dueOn <= today)
      .reduce((sum, item) => sum + item.amount, 0);

  return {
    today,
    current,
    previous,
    days,
    channels,
    topProducts,
    queue,
    lowStock,
    openReceivables,
    overdueReceivables,
    openPayables,
    dueToday,
  };
}

export function channelShare(revenue: number, total: number): number {
  if (total <= 0) return 0;
  return (revenue / total) * 100;
}

export function unitsSold(state: State, productId: string): number {
  return state.orders
    .filter((order) => order.status !== "cancelado")
    .flatMap((order) => order.items)
    .filter((item) => item.productId === productId)
    .reduce((sum, item) => sum + item.qty, 0);
}

