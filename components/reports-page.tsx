"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Field, Money, PageHeader, Pending } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fromCents } from "@/lib/finance";
import { findGraduate, findSale } from "@/lib/lookup";
import { buildUnitReport } from "@/lib/report-xlsx";
import { REPORT_FORMULAS, unitIndicators } from "@/lib/reports";
import { useStore } from "@/lib/store";

export function ReportsPage() {
  const { ready, state, viewerId, notice } = useStore();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;

  const rows = useMemo(() => {
    if (!state || !viewer) return [];
    return unitIndicators(state, viewer.role === "vendedor" ? viewer.id : undefined);
  }, [state, viewer]);

  if (!ready) return <Pending label="Abrindo o relatório…" />;
  if (!state) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Não foi possível abrir o relatório.
      </p>
    );
  }
  if (!viewer) return <PageHeader title="Relatórios" description="Entre para ver os indicadores." />;

  const text = query.trim().toLocaleLowerCase("pt-BR");
  const hits = !text
    ? []
    : [
        ...state.graduates
          .filter((graduate) => graduate.name.toLocaleLowerCase("pt-BR").includes(text))
          .map((graduate) => ({
            key: graduate.id,
            title: graduate.name,
            meta: "Formando",
            href: viewer.role === "operador" ? "/relatorios" : "/unidades",
          })),
        ...state.sales
          .filter((sale) => {
            const graduate = findGraduate(state, sale.graduateId);
            return `${sale.number} ${graduate?.name ?? ""}`.toLocaleLowerCase("pt-BR").includes(text);
          })
          .map((sale) => ({
            key: sale.id,
            title: sale.number,
            meta: findGraduate(state, sale.graduateId)?.name ?? "Contrato",
            href: viewer.role === "operador" ? "/sac" : `/vendas/${sale.id}`,
          })),
        ...(state.tickets ?? [])
          .filter((ticket) => {
            const sale = findSale(state, ticket.saleId);
            const graduate = findGraduate(state, ticket.graduateId);
            return `${ticket.number} ${sale?.number ?? ""} ${graduate?.name ?? ""}`.toLocaleLowerCase("pt-BR").includes(text);
          })
          .map((ticket) => ({ key: ticket.id, title: ticket.number, meta: "Protocolo", href: "/sac" })),
      ];

  async function exportSheet() {
    try {
      const blob = await buildUnitReport(
        rows.map((row) => ({
          label: row.label,
          graduates: row.graduates,
          contracts: row.contracts,
          cancelled: row.cancelled,
          albums: row.albums,
          open: viewer?.role === "operador" ? "—" : fromCents(row.openCents).toFixed(2),
          tickets: row.tickets,
        })),
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "relatorio-unidades.xlsx";
      anchor.click();
      URL.revokeObjectURL(url);
      setError("");
    } catch {
      setError("Não foi possível exportar a planilha.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Relatórios"
        title="Indicadores da unidade"
        description="Cada número traz a fórmula. Contrato cancelado não entra em contratos nem em álbuns vendidos."
        actions={
          <Button type="button" variant="outline" className="h-10 px-3" onClick={() => void exportSheet()}>
            Exportar xlsx
          </Button>
        }
      />
      {notice ? (
        <p role="alert" className="text-sm text-destructive">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome, contrato ou protocolo" className="h-10" />
      </Field>
      {text && hits.length === 0 ? <p className="text-sm text-muted-foreground">Nada com esse nome, contrato ou protocolo.</p> : null}
      {hits.length > 0 ? (
        <ul className="space-y-2">
          {hits.slice(0, 12).map((hit) => (
            <li key={hit.key}>
              <Link href={hit.href} className="block rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                <span className="font-medium">{hit.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{hit.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="space-y-2 text-sm text-muted-foreground">
        <p>{REPORT_FORMULAS.graduates}</p>
        <p>{REPORT_FORMULAS.contracts}</p>
        <p>{REPORT_FORMULAS.cancelled}</p>
        <p>{REPORT_FORMULAS.albums}</p>
        {viewer.role !== "operador" ? <p>{REPORT_FORMULAS.open}</p> : null}
        <p>{REPORT_FORMULAS.tickets}</p>
      </section>

      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma unidade para somar.</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.unit.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="font-medium">{row.label}</p>
            <p className="mt-2 text-sm">
              Formandos {row.graduates} · contratos {row.contracts} · cancelados {row.cancelled} · álbuns vendidos {row.albums}
              {viewer.role !== "operador" ? (
                <>
                  {" "}
                  · em aberto <Money value={fromCents(row.openCents)} />
                </>
              ) : null}{" "}
              · protocolos {row.tickets}
            </p>
            <p className="mt-2 flex flex-wrap gap-3 text-sm">
              {viewer.role !== "operador" ? (
                <Link href="/unidades" className="underline">
                  Ver unidade
                </Link>
              ) : null}
              {viewer.role !== "operador" ? (
                <Link href="/vendas" className="underline">
                  Ver contratos
                </Link>
              ) : null}
              {viewer.role !== "operador" ? (
                <Link href="/financeiro" className="underline">
                  Ver financeiro
                </Link>
              ) : null}
              <Link href="/sac" className="underline">
                Ver protocolos
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
