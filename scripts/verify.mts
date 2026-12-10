import assert from "node:assert/strict";
import { todayStamp } from "../lib/dates";
import { orderTotal } from "../lib/money";
import {
  advanceOrder,
  cancelOrder,
  emitInvoice,
  placeOrder,
} from "../lib/ops";
import { createSeed } from "../lib/seed";
import { buildDashboard } from "../lib/metrics";

const today = "2026-12-10";
const seed = createSeed(today);
assert.equal(todayStamp(new Date(2026, 11, 10)), today);
assert.ok(seed.orders.length > 10);
assert.ok(seed.products.every((product) => product.stock >= 0));

const board = buildDashboard(seed, today);
assert.ok(board.current.revenue > board.previous.revenue);
assert.ok(board.lowStock.some((product) => product.stock === 0));
assert.ok(board.queue.length >= 3);

const product = seed.products.find((item) => item.sku === "ILU-LUNA");
assert.ok(product);
const before = product.stock;
const placed = placeOrder(
  seed,
  {
    customerId: seed.customers[0].id,
    channel: "whatsapp",
    payment: "pix",
    shipping: 0,
    lines: [{ productId: product.id, qty: 2 }],
  },
  today,
);
assert.equal(placed.result.ok, true);
if (!placed.result.ok) process.exit(1);
const updated = placed.state.products.find((item) => item.id === product.id);
assert.equal(updated?.stock, before - 2);
const created = placed.state.orders.find((order) => order.id === placed.result.id);
assert.ok(created);
assert.equal(created.status, "aprovado");
assert.ok(orderTotal(created) > 0);

const blocked = placeOrder(
  placed.state,
  {
    customerId: seed.customers[0].id,
    channel: "loja",
    payment: "pix",
    shipping: 0,
    lines: [{ productId: product.id, qty: 999 }],
  },
  today,
);
assert.equal(blocked.result.ok, false);

const emitted = emitInvoice(placed.state, placed.result.id, today);
assert.equal(emitted.result.ok, true);
const again = emitInvoice(emitted.state, placed.result.id, today);
assert.equal(again.result.ok, false);

let moved = emitted.state;
for (let step = 0; step < 3; step += 1) {
  const next = advanceOrder(moved, placed.result.id, "BR123");
  assert.equal(next.result.ok, true);
  moved = next.state;
}
const done = moved.orders.find((order) => order.id === placed.result.id);
assert.equal(done?.status, "entregue");
assert.equal(done?.tracking, "BR123");

const canceled = cancelOrder(moved, placed.result.id, today);
assert.equal(canceled.result.ok, true);
if (canceled.result.ok) assert.equal(canceled.result.refund, false);
const restored = canceled.state.products.find((item) => item.id === product.id);
assert.equal(restored?.stock, before);

console.log("ops ok", {
  revenue30: Math.round(board.current.revenue),
  previous: Math.round(board.previous.revenue),
  queue: board.queue.length,
  low: board.lowStock.length,
});
