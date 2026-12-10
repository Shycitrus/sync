"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PlusIcon } from "lucide-react";
import { CHANNELS } from "@/lib/catalog";
import { formatLong, formatMoney, formatShort, greeting } from "@/lib/format";
import { buildDashboard, channelShare, suggestBuy } from "@/lib/metrics";
import { orderTotal } from "@/lib/money";
import { useStore } from "@/lib/store";
import { todayStamp } from "@/lib/dates";
import { Delta, Money, PageSkeleton, Panel, StatusPill } from "@/components/bits";
import { NewOrderDialog } from "@/components/new-order-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function HomePage() {
  const { ready, state, setPreset } = useStore();
  const [creating, setCreating] = useState(false);
  if (!ready || !state) return <PageSkeleton />;

  const today = todayStamp();
  const board = buildDashboard(state, today);
  const channelTotal = board.channels.reduce((sum, row) => sum + row.revenue, 0);
  const peak = board.days.reduce(
    (best, day) => (day.revenue > best.revenue ? day : best),
    board.days[0],
  );
  const maxBar = Math.max(...board.days.map((day) => day.revenue), 1);

  const queueText =
    board.queue.length === 0
      ? "nenhum pedido na fila"
      : board.queue.length === 1
        ? "1 pedido na fila"
        : `${board.queue.length} pedidos na fila`;
  const stockText =
    board.lowStock.length === 0
      ? "estoque dentro do mínimo"
      : board.lowStock.length === 1
        ? "1 produto pedindo reposição"
        : `${board.lowStock.length} produtos pedindo reposição`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{formatLong(today)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {greeting()}. A Casa Lumina tem {queueText} e {stockText}.
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Operação de exemplo, guardada só neste navegador. Nada aqui é enviado à
            SEFAZ nem aos marketplaces.
          </p>
        </div>
        <Button size="lg" onClick={() => setCreating(true)}>
          <PlusIcon />
          Novo pedido
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Faturamento · 30 dias"
          value={board.current.revenue}
          hint={
            <Delta current={board.current.revenue} previous={board.previous.revenue} />
          }
        />
        <Kpi
          label="Pedidos · 30 dias"
          value={board.current.orders}
          money={false}
          hint={
            <p className="text-xs text-muted-foreground">
              {board.previous.orders} no período anterior
            </p>
          }
        />
        <Kpi
          label="Ticket médio"
          value={board.current.ticket}
          hint={<p className="text-xs text-muted-foreground">Com frete, sem cancelados</p>}
        />
        <Kpi
          label="Margem estimada"
          value={board.current.margin}
          hint={
            <p className="text-xs text-muted-foreground">
              Desconta custo e taxa do canal
            </p>
          }
        />
      </div>

      <div className="grid min-w-0 gap-3 xl:grid-cols-5">
        <Panel title="Faturamento dos últimos 14 dias" className="xl:col-span-3">
          <div
            className="grid h-44 items-end gap-1"
            style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}
          >
            {board.days.map((day) => {
              const height = day.revenue <= 0 ? 4 : Math.max(8, (day.revenue / maxBar) * 100);
              return (
                <div key={day.date} className="flex h-full min-w-0 flex-col">
                  <div className="flex min-h-0 flex-1 items-end">
                    <div
                      title={`${formatShort(day.date)} · ${formatMoney(day.revenue)}`}
                      className="w-full rounded-t-md bg-primary/85"
                      style={{ height: `${height}%` }}
                    />
                  </div>
                  <span className="mt-1 truncate text-center text-[10px] text-muted-foreground tabular-nums">
                    {formatShort(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Pico em {formatShort(peak.date)} · <Money value={peak.revenue} />
          </p>
        </Panel>

        <Panel title="Por canal · 30 dias" className="xl:col-span-2">
          <ul className="space-y-3">
            {board.channels.map((row) => (
              <li key={row.channel}>
                <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${CHANNELS[row.channel].dot}`} />
                    {CHANNELS[row.channel].label}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatMoney(row.revenue)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${channelShare(row.revenue, channelTotal)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t pt-3">
            <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Mais vendidos
            </p>
            <ul className="space-y-1.5 text-sm">
              {board.topProducts.map((product) => (
                <li key={product.name} className="flex justify-between gap-3">
                  <span className="truncate">{product.name}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {product.qty} un
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel
          title="Fila de expedição"
          action={
            <Link
              href="/pedidos"
              className="text-xs font-medium text-primary"
              onClick={() => setPreset({ page: "orders", filter: "fila" })}
            >
              Ver fila
            </Link>
          }
        >
          {board.queue.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nada esperando separação ou envio.</p>
          ) : (
            <ul className="space-y-2">
              {board.queue.slice(0, 5).map((order) => {
                const customer = state.customers.find((item) => item.id === order.customerId);
                return (
                  <li key={order.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {order.number} · {customer?.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {CHANNELS[order.channel].short} · <Money value={orderTotal(order)} />
                      </p>
                    </div>
                    <StatusPill status={order.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Estoque em atenção"
          action={
            <Link
              href="/produtos"
              className="text-xs font-medium text-primary"
              onClick={() => setPreset({ page: "products", filter: "baixo" })}
            >
              Ver produtos
            </Link>
          }
        >
          {board.lowStock.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tudo acima do mínimo.</p>
          ) : (
            <ul className="space-y-2">
              {board.lowStock.slice(0, 5).map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{product.name}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {product.stock} / mín. {product.minStock}
                    {suggestBuy(product) > 0 ? ` · comprar ${suggestBuy(product)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Financeiro"
          action={
            <Link
              href="/financeiro"
              className="text-xs font-medium text-primary"
              onClick={() => setPreset({ page: "finance", filter: "vencidos" })}
            >
              Ver vencidos
            </Link>
          }
        >
          <dl className="space-y-2 text-sm">
            <Row label="A receber" value={board.openReceivables} />
            <Row label="Vencido a receber" value={board.overdueReceivables} warn />
            <Row label="A pagar" value={board.openPayables} />
            <Row label="Contas até hoje" value={board.dueToday} />
          </dl>
        </Panel>
      </div>

      {creating ? <NewOrderDialog open onOpenChange={setCreating} /> : null}
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  money = true,
}: {
  label: string;
  value: number;
  hint: ReactNode;
  money?: boolean;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">
          {money ? formatMoney(value) : value}
        </CardTitle>
      </CardHeader>
      <CardContent>{hint}</CardContent>
    </Card>
  );
}

function Row({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={warn && value > 0 ? "font-medium text-rose-800" : "font-medium"}>
        <Money value={value} />
      </dd>
    </div>
  );
}
