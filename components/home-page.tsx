"use client";

import Link from "next/link";
import { albumPace, isAlbum } from "@/lib/album";
import { PRODUCTS } from "@/lib/catalog";
import { todayStamp } from "@/lib/dates";
import { formatDay, formatLong, formatMoney, greeting } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import { saleTotal } from "@/lib/totals";
import type { Sale, SaleItem } from "@/lib/types";
import { PageHeader, Pending } from "@/components/bits";
import { buttonVariants } from "@/components/ui/button";

type Row = { sale: Sale; item: SaleItem };

export function HomePage() {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const today = todayStamp();
  const month = today.slice(0, 7);
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  const own = viewer?.role === "vendedor";
  const sales = state.sales.filter((sale) => sale.cancelled !== true && (!own || sale.sellerId === viewer?.id));
  const rows: Row[] = sales.flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const sold = sales.filter((sale) => sale.createdOn.startsWith(month));
  const soldItems = sold.flatMap((sale) => sale.items);
  const soldAlbums = soldItems.filter((item) => isAlbum(item.kind)).length;
  const revenue = sold.reduce((sum, sale) => sum + saleTotal(sale), 0);
  const produced = rows.filter(
    (row) =>
      row.item.updatedOn.startsWith(month) &&
      (row.item.stage === "conferencia" || row.item.stage === "envio" || row.item.stage === "entregue"),
  );
  const late = rows.filter((row) => {
    if (row.item.stage === "entregue") return false;
    if (isAlbum(row.item.kind) && albumPace(row.sale.createdOn, today) === "atrasado") return true;
    return row.sale.deadline < today;
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${greeting()} · ${formatLong(today)}`}
        title={own ? "Seu mês" : "Painel"}
        actions={
          viewer?.role === "operador" ? (
            <Link href="/producao" className={buttonVariants({ className: "h-10 px-3" })}>
              Produção
            </Link>
          ) : (
            <Link href="/vender" className={buttonVariants({ className: "h-10 px-3" })}>
              Nova venda
            </Link>
          )
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Vendas no mês", String(sold.length)],
          ["Álbuns vendidos", String(soldAlbums)],
          ["Itens produzidos", String(produced.length)],
          ["Atrasados", String(late.length)],
        ].map(([label, value]) => (
          <article key={label} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
          </article>
        ))}
      </section>

      <p className="text-sm text-muted-foreground">
        Faturado no mês: <span className="font-medium text-foreground">{formatMoney(revenue)}</span>
        {" · "}
        {soldItems.length} {soldItems.length === 1 ? "item" : "itens"}
      </p>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="text-sm font-medium">Atrasados</h2>
          {late.length === 0 ? (
            <p className="mt-3 rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">Nenhum.</p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl bg-card ring-1 ring-foreground/10">
              {late.slice(0, 8).map((row) => {
                const graduate = findGraduate(state, row.sale.graduateId);
                return (
                  <li key={row.item.id}>
                    <Link href={`/vendas/${row.sale.id}`} className="block px-4 py-3 hover:bg-muted/60">
                      <span className="block font-medium">
                        {PRODUCTS[row.item.kind].label} · {graduate?.name ?? "Formando"}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {graduate?.institution || "Sem escola"} · prazo {formatDay(row.sale.deadline)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div>
          <h2 className="text-sm font-medium">Vendas do mês</h2>
          {sold.length === 0 ? (
            <p className="mt-3 rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">Nenhuma.</p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl bg-card ring-1 ring-foreground/10">
              {sold.slice(0, 8).map((sale) => {
                const graduate = findGraduate(state, sale.graduateId);
                const seller = findSeller(state, sale.sellerId);
                return (
                  <li key={sale.id}>
                    <Link href={`/vendas/${sale.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/60">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {sale.number} · {graduate?.name ?? "Formando"}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {seller?.name ?? "Vendedor"} · {sale.items.map((item) => PRODUCTS[item.kind].label).join(", ")}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">{formatMoney(saleTotal(sale))}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
