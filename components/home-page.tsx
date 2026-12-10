"use client";

import Link from "next/link";
import { BOARD_STAGES, PRODUCTS, STAGES } from "@/lib/catalog";
import { todayStamp } from "@/lib/dates";
import { formatDay, formatLong, greeting } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import { saleTotal } from "@/lib/totals";
import type { Stage } from "@/lib/types";
import { Money, PageHeader, Pending, StagePill } from "@/components/bits";
import { buttonVariants } from "@/components/ui/button";

const FLOW: { stage: Stage; text: string }[] = [
  { stage: "venda", text: "Na casa do formando, o vendedor fecha os itens e o contrato nasce preenchido." },
  { stage: "producao", text: "Com o link do Dropbox, o item entra em produção. O ZIP leva o contrato e os arquivos." },
  { stage: "conferencia", text: "Alguém confere o material. Se falhar, volta para produção com o motivo." },
  { stage: "envio", text: "O item conferido sai para o formando, com rastreio." },
];

export function HomePage() {
  const { ready, state } = useStore();
  if (!ready || !state) return <Pending />;
  const today = todayStamp();
  const items = state.sales.flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const count = (stage: Stage) => items.filter((entry) => entry.item.stage === stage).length;
  const visits = state.graduates
    .filter((graduate) => graduate.nextVisit && graduate.nextVisit >= today)
    .sort((a, b) => a.nextVisit.localeCompare(b.nextVisit));
  const recent = state.sales.slice(0, 5);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${greeting()} · ${formatLong(today)}`}
        title="A visita vira contrato e ordem de serviço"
        description="O vendedor registra a venda na casa do formando. O Prumo preenche o contrato, junta os arquivos do Dropbox num ZIP e acompanha cada item até o envio."
        actions={
          <Link href="/vender" className={buttonVariants({ className: "h-10 px-3" })}>
            Registrar venda
          </Link>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Visitas de hoje", String(visits.filter((graduate) => graduate.nextVisit === today).length)],
          ["Em produção", String(count("producao"))],
          ["Em conferência", String(count("conferencia"))],
          ["Para enviar", String(count("envio"))],
        ].map(([label, value]) => (
          <article key={label} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
          </article>
        ))}
      </section>

      <section>
        <h2 className="text-sm font-medium">O caminho de cada item</h2>
        <ol className="mt-3 grid gap-3 md:grid-cols-4">
          {FLOW.map((step, index) => (
            <li key={step.stage} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-primary">0{index + 1}</p>
                <StagePill stage={step.stage} />
              </div>
              <p className="mt-2 font-medium">{STAGES[step.stage].label}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
              <p className="mt-3 text-sm tabular-nums text-muted-foreground">
                {count(step.stage)} {count(step.stage) === 1 ? "item" : "itens"}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">
          <Link href="/producao" className="font-medium text-primary">
            Abrir a fila
          </Link>
          {BOARD_STAGES.map((stage) => ` · ${STAGES[stage].label}`).join("")}
          {count("entregue") > 0 ? ` · ${count("entregue")} entregues` : ""}
        </p>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0">
          <h2 className="text-sm font-medium">Próximas visitas</h2>
          {visits.length === 0 ? (
            <p className="mt-3 rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
              Nenhuma visita marcada. O vendedor cadastra o formando na hora, na casa dele.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {visits.map((graduate) => (
                <li key={graduate.id} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{graduate.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {graduate.course} · {graduate.institution}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {graduate.nextVisit === today ? "Hoje" : formatDay(graduate.nextVisit)} · {graduate.address}
                      </p>
                    </div>
                    <Link
                      href={`/vender?formando=${graduate.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Vender
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-medium">Contratos recentes</h2>
          <ul className="mt-3 divide-y rounded-xl bg-card ring-1 ring-foreground/10">
            {recent.map((sale) => {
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
                    <span className="shrink-0 text-sm">
                      <Money value={saleTotal(sale)} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        Formandos e vendas de exemplo ficam só neste navegador. Um link compartilhado do Dropbox, de pasta ou de arquivo, passa a entrar no ZIP da ordem de serviço.
      </p>
    </div>
  );
}
