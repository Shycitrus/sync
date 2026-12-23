"use client";

import { useState } from "react";
import Link from "next/link";
import { PAYMENTS, PRODUCTS, STAGES } from "@/lib/catalog";
import { formatDay } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import { saleTotal } from "@/lib/totals";
import { Money, PageHeader, Pending, StagePill } from "@/components/bits";
import { Choice } from "@/components/choice";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SalesPage() {
  const { ready, state, viewerId } = useStore();
  const [query, setQuery] = useState("");
  const [sellerId, setSellerId] = useState("todos");
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  const admin = viewer?.role === "admin";
  const term = query.trim().toLocaleLowerCase("pt-BR");
  const sellers = state.sellers
    .filter((person) => state.sales.some((sale) => sale.sellerId === person.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const sales = state.sales.filter((sale) => {
    if (viewer?.role === "vendedor" && sale.sellerId !== viewer.id) return false;
    if (admin && sellerId !== "todos" && sale.sellerId !== sellerId) return false;
    if (!term) return true;
    const graduate = findGraduate(state, sale.graduateId);
    const seller = findSeller(state, sale.sellerId);
    const hay = `${sale.number} ${graduate?.name ?? ""} ${graduate?.course ?? ""} ${admin ? seller?.name ?? "" : ""}`.toLocaleLowerCase("pt-BR");
    return hay.includes(term);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contratos"
        title="Ordens de serviço"
        description="Cada venda gera um contrato preenchível. O arquivo do cadastro segue para a produção."
        actions={
          <Link href="/vender" className={buttonVariants({ className: "h-10 px-3" })}>
            Nova venda
          </Link>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={admin ? "Buscar por contrato, formando, curso ou vendedor" : "Buscar por contrato, formando ou curso"}
          aria-label="Buscar contratos"
          className="h-10 max-w-md bg-card"
        />
        {admin ? (
          <Choice
            value={sellerId}
            onValueChange={setSellerId}
            label="Vendedor"
            className="h-10 w-full sm:w-64"
            options={[
              { value: "todos", label: "Todos os vendedores" },
              ...sellers.map((seller) => ({ value: seller.id, label: seller.name })),
            ]}
          />
        ) : null}
      </div>
      {sales.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Nenhum contrato com esse filtro.
        </p>
      ) : (
        <ul className="divide-y rounded-xl bg-card ring-1 ring-foreground/10">
          {sales.map((sale) => {
            const graduate = findGraduate(state, sale.graduateId);
            const seller = findSeller(state, sale.sellerId);
            return (
              <li key={sale.id}>
                <Link href={`/vendas/${sale.id}`} className="block px-4 py-4 hover:bg-muted/60">
                  <span className="flex flex-wrap items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {sale.number} · {graduate?.name ?? "Formando"}
                        {sale.cancelled ? " · Cancelado" : ""}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {seller?.name ?? "Vendedor"} · {formatDay(sale.createdOn)} · prazo {formatDay(sale.deadline)} · {PAYMENTS[sale.payment]}
                      </span>
                    </span>
                    <Money value={saleTotal(sale)} className="font-medium" />
                  </span>
                  <span className="mt-3 flex flex-wrap gap-2">
                    {sale.items.map((item) => (
                      <span key={item.id} className="inline-flex items-center gap-2 text-sm">
                        <span>{PRODUCTS[item.kind].label}</span>
                        <StagePill stage={item.stage} />
                        <span className="sr-only">{STAGES[item.stage].label}</span>
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
