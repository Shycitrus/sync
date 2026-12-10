"use client";

import { CHANNEL_ORDER, CHANNELS, STORE, feeLabel } from "@/lib/catalog";
import { todayStamp, addDays } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { orderTotal } from "@/lib/money";
import { useStore } from "@/lib/store";
import { PageHeader, PageSkeleton } from "@/components/bits";

const NOTES: Record<(typeof CHANNEL_ORDER)[number], string> = {
  mercado_livre: "Pedidos do anúncio e a taxa de 16% entram na margem estimada.",
  shopee: "Mesma vitrine, outra taxa. O saldo de estoque é único.",
  magalu: "Venda de marketplace com a mesma fila de expedição da loja.",
  loja: "A loja própria da Casa Lumina, com taxa só de meio de pagamento.",
  whatsapp: "Venda direta, sem comissão de canal. O frete pode ser zero na retirada.",
};

export function ChannelsPage() {
  const { ready, state } = useStore();
  if (!ready || !state) return <PageSkeleton />;
  const today = todayStamp();
  const start = addDays(today, -29);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={STORE.trade}
        title="Canais de venda"
        description="Uma loja que vende em vários lugares enxerga o pedido, o estoque e a taxa no mesmo lugar. Aqui a sincronização é de demonstração: nada é lido do Mercado Livre, da Shopee ou da Magalu."
      />
      <div className="grid gap-3 md:grid-cols-2">
        {CHANNEL_ORDER.map((id) => {
          const meta = CHANNELS[id];
          const orders = state.orders.filter(
            (order) =>
              order.channel === id &&
              order.status !== "cancelado" &&
              order.createdOn >= start &&
              order.createdOn <= today,
          );
          const revenue = orders.reduce((sum, order) => sum + orderTotal(order), 0);
          return (
            <article key={id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-medium">
                    <span className={`size-2.5 rounded-full ${meta.dot}`} />
                    {meta.label}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{NOTES[id]}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-950">
                  Na operação
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Taxa</dt>
                  <dd className="font-medium tabular-nums">{feeLabel(meta.fee)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Pedidos · 30 dias</dt>
                  <dd className="font-medium tabular-nums">{orders.length}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Faturamento</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(revenue)}</dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">
        {STORE.legal} · {STORE.document} · {STORE.city}/{STORE.state}. Para lançar uma venda de
        qualquer canal, use Novo pedido.
      </p>
    </div>
  );
}
