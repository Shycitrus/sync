"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Field, Money, PageHeader, Pending } from "@/components/bits";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { todayStamp } from "@/lib/dates";
import {
  contractOpen,
  contractPaid,
  fromCents,
  installmentOpen,
  installmentPaid,
  isOverdue,
  settlementBalance,
} from "@/lib/finance";
import { formatDay, parseDecimal } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import { saleTotal } from "@/lib/totals";

export function FinancePage() {
  const { ready, state, viewerId, refreshOperation } = useStore();
  const [saleId, setSaleId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [error, setError] = useState("");
  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;
  const today = todayStamp();

  const sales = useMemo(() => {
    if (!state || !viewer) return [];
    return state.sales.filter((sale) => viewer.role === "admin" || sale.sellerId === viewer.id);
  }, [state, viewer]);

  if (!ready || !state) return <Pending />;
  if (!viewer || (viewer.role !== "admin" && viewer.role !== "vendedor")) {
    return <PageHeader title="Financeiro" description="O financeiro fica com admin e vendedor." />;
  }

  const installments = state.installments ?? [];
  const entries = state.ledgerEntries ?? [];
  const settlements = state.settlements ?? [];
  const lines = state.settlementLines ?? [];
  const selected = sales.find((sale) => sale.id === saleId) ?? sales[0] ?? null;
  const selectedInstallments = selected
    ? installments.filter((item) => item.saleId === selected.id).sort((a, b) => a.number - b.number)
    : [];
  const representatives = state.sellers.filter((person) => person.role === "vendedor" || person.role === "admin");
  const representative =
    viewer.role === "vendedor"
      ? viewer.id
      : representatives.some((person) => person.id === sellerId)
        ? sellerId
        : representatives[0]?.id ?? "";
  const companyOpen = sales
    .filter((sale) => sale.cancelled !== true)
    .reduce((sum, sale) => sum + contractOpen(sale.id, installments, entries), 0);

  async function post(path: string, body: object) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      setError(data?.error || "Não foi possível guardar o financeiro.");
      return false;
    }
    await refreshOperation();
    setError("");
    return true;
  }

  async function pay(installmentId: string) {
    const value = parseDecimal(amount);
    if (value === null) {
      setError("Informe o valor do pagamento.");
      return;
    }
    const ok = await post("/api/finance/pay", { installmentId, amount: value, note });
    if (!ok) return;
    setAmount("");
    setNote("");
    toast.success("Pagamento lançado.");
  }

  async function reverse(installmentId: string) {
    const value = parseDecimal(amount);
    if (value === null) {
      setError("Informe o valor do estorno.");
      return;
    }
    const ok = await post("/api/finance/reverse", { installmentId, amount: value, note });
    if (!ok) return;
    setAmount("");
    setNote("");
    toast.success("Estorno lançado.");
  }

  async function openSettlement() {
    const ok = await post("/api/finance/settlements", { sellerId: representative });
    if (!ok) return;
    toast.success("Acerto aberto com os lançamentos.");
  }

  async function markPaid(settlementId: string) {
    const ok = await post("/api/finance/settlements/pay", { settlementId });
    if (!ok) return;
    toast.success("Acerto marcado como pago.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financeiro"
        title="Parcelas e acerto"
        description="A venda e o pagamento são estados separados. O saldo do acerto sai dos lançamentos. Não há baixa bancária e a comissão ainda não entra."
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <p className="text-sm">
        Em aberto na empresa: <Money value={fromCents(companyOpen)} />
      </p>

      {sales.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum contrato para receber.</p> : null}
      <ul className="space-y-3">
        {sales.map((sale) => {
          const graduate = findGraduate(state, sale.graduateId);
          const open = contractOpen(sale.id, installments, entries);
          const late = installments.some((item) => item.saleId === sale.id && isOverdue(item, entries, today));
          return (
            <li key={sale.id}>
              <button
                type="button"
                className="w-full rounded-xl bg-card p-4 text-left ring-1 ring-foreground/10"
                onClick={() => setSaleId(sale.id)}
              >
                <p className="font-medium">
                  {sale.number} · {graduate?.name ?? "Formando"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {sale.cancelled ? "Contrato cancelado" : "Vendido"} · {sale.cancelled ? "Recebível parado" : open > 0 ? (late ? "Em atraso" : "Em aberto") : "Quitado"} · vendido{" "}
                  <Money value={saleTotal(sale)} /> · pago <Money value={fromCents(contractPaid(sale.id, entries))} /> · saldo{" "}
                  <Money value={fromCents(open)} />
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      {selected ? (
        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">Parcelas de {selected.number}</h2>
          <Field label="Valor">
            <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" className="h-10" />
          </Field>
          <Field label="Observação">
            <Input value={note} onChange={(event) => setNote(event.target.value)} className="h-10" />
          </Field>
          <ul className="space-y-3">
            {selectedInstallments.map((installment) => {
              const open = installmentOpen(installment, entries);
              const paid = installmentPaid(installment.id, entries);
              return (
                <li key={installment.id} className="rounded-lg bg-muted/40 p-3">
                  <p className="text-sm font-medium">
                    Parcela {installment.number} · vence {formatDay(installment.dueOn)}
                    {isOverdue(installment, entries, today) ? " · em atraso" : ""}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Valor <Money value={fromCents(installment.amountCents)} /> · pago <Money value={fromCents(paid)} /> · saldo{" "}
                    <Money value={fromCents(open)} />
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" className="h-10 px-3" onClick={() => void pay(installment.id)}>
                      Lançar pagamento
                    </Button>
                    <Button type="button" variant="outline" className="h-10 px-3" onClick={() => void reverse(installment.id)}>
                      Estornar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <h3 className="text-sm font-medium">Histórico</h3>
          {entries.filter((entry) => entry.saleId === selected.id).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum pagamento ou estorno ainda.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {[...entries.filter((entry) => entry.saleId === selected.id)].reverse().map((entry) => (
                <li key={entry.id}>
                  {formatDay(entry.on)} · {entry.kind === "pagamento" ? "Pagamento" : "Estorno"} ·{" "}
                  <Money value={fromCents(entry.amountCents)} />
                  {entry.note ? ` · ${entry.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Acerto do representante</h2>
        <p className="text-sm text-muted-foreground">
          O saldo é a soma dos pagamentos menos os estornos incluídos. Comissão não entra neste acerto.
        </p>
        {viewer.role === "admin" ? (
          <Field label="Representante">
            <Choice
              label="Representante"
              value={representative}
              onValueChange={setSellerId}
              options={representatives.map((person) => ({ value: person.id, label: person.name }))}
            />
          </Field>
        ) : null}
        <Button type="button" className="h-10 px-3" onClick={() => void openSettlement()}>
          Abrir acerto
        </Button>
        {settlements.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum acerto ainda.</p> : null}
        <ul className="space-y-3">
          {settlements.map((settlement) => {
            const seller = findSeller(state, settlement.sellerId);
            const ownLines = lines.filter((line) => line.settlementId === settlement.id);
            return (
              <li key={settlement.id} className="rounded-lg bg-muted/40 p-3">
                <p className="font-medium">
                  {settlement.number} · {seller?.name ?? "Representante"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDay(settlement.createdOn)} · {settlement.status === "pago" ? `Pago em ${formatDay(settlement.paidOn)}` : "Aberto"} ·{" "}
                  {ownLines.length} lançamento{ownLines.length === 1 ? "" : "s"} · saldo <Money value={fromCents(settlementBalance(ownLines))} />
                </p>
                {settlement.status === "aberto" && viewer.role === "admin" ? (
                  <Button type="button" variant="outline" className="mt-3 h-10 px-3" onClick={() => void markPaid(settlement.id)}>
                    Marcar como pago
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
