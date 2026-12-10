"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Money, PageHeader, PageSkeleton, StatusPill } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDay } from "@/lib/format";
import { orderTotal } from "@/lib/money";
import { useStore } from "@/lib/store";

export function InvoicesPage() {
  const { ready, state, emitInvoice } = useStore();
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return state.orders
      .filter((order) => order.status !== "cancelado" || order.invoice.status !== "pendente")
      .filter((order) => {
        if (!term) return true;
        const customer = state.customers.find((item) => item.id === order.customerId);
        return `${order.number} ${order.invoice.number ?? ""} ${customer?.name ?? ""}`
          .toLocaleLowerCase("pt-BR")
          .includes(term);
      })
      .sort((a, b) => (a.createdOn < b.createdOn ? 1 : -1));
  }, [query, state]);

  if (!ready || !state) return <PageSkeleton />;

  const pending = state.orders.filter(
    (order) => order.invoice.status === "pendente" && order.status !== "cancelado" && order.status !== "aberto",
  ).length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Fiscal"
        title="Notas fiscais"
        description={
          pending === 0
            ? "Nenhuma NF-e pronta para emitir. Aprove os pedidos em aberto antes."
            : pending === 1
              ? "1 NF-e pode ser autorizada a partir de um pedido aprovado."
              : `${pending} NF-e podem ser autorizadas a partir de pedidos aprovados.`
        }
      />
      <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
        Isto simula a autorização. O Prumo não transmite XML, não gera DANFE e não fala com a
        SEFAZ.
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Pedido, número da nota ou cliente"
        aria-label="Filtrar notas"
        className="bg-card sm:max-w-sm"
      />
      <div className="rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pedido</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Situação da venda</TableHead>
              <TableHead>NF-e</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((order) => {
              const customer = state.customers.find((item) => item.id === order.customerId);
              const canEmit =
                order.invoice.status === "pendente" &&
                order.status !== "aberto" &&
                order.status !== "cancelado";
              return (
                <TableRow key={order.id}>
                  <TableCell>
                    <span className="block font-medium">{order.number}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDay(order.createdOn)}
                    </span>
                  </TableCell>
                  <TableCell>{customer?.name}</TableCell>
                  <TableCell>
                    <StatusPill status={order.status} />
                  </TableCell>
                  <TableCell>
                    {order.invoice.status === "autorizada"
                      ? `Autorizada · ${order.invoice.number}`
                      : order.invoice.status === "cancelada"
                        ? "Cancelada"
                        : "Pendente"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={orderTotal(order)} />
                  </TableCell>
                  <TableCell className="text-right">
                    {canEmit ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          const result = emitInvoice(order.id);
                          if (!result.ok) toast.error(result.message);
                          else
                            toast.success(
                              `NF-e ${result.invoiceNumber} autorizada. Simulação, sem envio à SEFAZ.`,
                            );
                        }}
                      >
                        Emitir
                      </Button>
                    ) : order.invoice.status === "pendente" && order.status === "aberto" ? (
                      <span className="text-xs text-muted-foreground">Aprove antes</span>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
