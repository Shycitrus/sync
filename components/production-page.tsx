"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { DownloadZipButton } from "@/components/download-zip";
import { Field, PageHeader, Pending, StagePill } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { BOARD_STAGES, PRODUCTS, STAGES, isStage, osNumber } from "@/lib/catalog";
import { formatDay } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { ContractPatch, Sale, SaleItem, Stage, State } from "@/lib/types";
import { zipRequestFromSale } from "@/lib/zip-request";

type Card = { sale: Sale; item: SaleItem };

export function ProductionPage() {
  const params = useSearchParams();
  const asked = params.get("etapa") ?? "";
  const initial: Stage = isStage(asked) ? asked : "producao";
  const { ready, state } = useStore();
  const [stage, setStage] = useState<Stage>(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!ready || !state) return <Pending />;

  const cards: Card[] = state.sales.flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const of = (target: Stage) => cards.filter((card) => card.item.stage === target);
  const selected = cards.find((card) => `${card.sale.id}:${card.item.id}` === openId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fila"
        title="Produção"
        description="Cada item anda sozinho: venda, produção, conferência e envio. A conferência pode devolver o material, com o motivo escrito na ordem de serviço."
      />

      <div className="flex gap-2 overflow-x-auto md:hidden">
        {[...BOARD_STAGES, "entregue" as const].map((item) => (
          <Button
            key={item}
            type="button"
            variant={stage === item ? "default" : "outline"}
            onClick={() => setStage(item)}
          >
            {STAGES[item].label}
            <span className="tabular-nums">{of(item).length}</span>
          </Button>
        ))}
      </div>

      <div className="md:hidden">
        <Column
          stage={stage}
          cards={of(stage)}
          state={state}
          onOpen={(card) => setOpenId(`${card.sale.id}:${card.item.id}`)}
        />
      </div>

      <div className="hidden gap-3 md:grid md:grid-cols-4">
        {BOARD_STAGES.map((item) => (
          <Column
            key={item}
            stage={item}
            cards={of(item)}
            state={state}
            onOpen={(card) => setOpenId(`${card.sale.id}:${card.item.id}`)}
          />
        ))}
      </div>

      <section className="hidden md:block">
        <h2 className="text-sm font-medium">Entregues</h2>
        {of("entregue").length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nenhum item entregue ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {of("entregue").map((card) => {
              const graduate = findGraduate(state, card.sale.graduateId);
              return (
                <li key={card.item.id}>
                  <button
                    type="button"
                    className="rounded-full bg-card px-3 py-1 text-sm ring-1 ring-foreground/10"
                    onClick={() => setOpenId(`${card.sale.id}:${card.item.id}`)}
                  >
                    {PRODUCTS[card.item.kind].label} · {graduate?.name ?? "Formando"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {selected ? (
        <ItemSheet
          key={selected.item.id}
          state={state}
          sale={selected.sale}
          item={selected.item}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}

function Column({
  stage,
  cards,
  state,
  onOpen,
}: {
  stage: Stage;
  cards: Card[];
  state: State;
  onOpen: (card: Card) => void;
}) {
  return (
    <section className="min-w-0 rounded-xl bg-muted/50 p-2">
      <header className="flex items-center justify-between px-1 py-1">
        <h2 className="text-sm font-medium">{STAGES[stage].label}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{cards.length}</span>
      </header>
      <p className="px-1 pb-2 text-xs text-muted-foreground">{STAGES[stage].hint}</p>
      {cards.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
          Nenhum item nesta etapa.
        </p>
      ) : (
        <ul className="space-y-2">
          {cards.map((card) => {
            const graduate = findGraduate(state, card.sale.graduateId);
            return (
              <li key={card.item.id}>
                <button
                  type="button"
                  onClick={() => onOpen(card)}
                  className="w-full rounded-lg bg-card p-3 text-left ring-1 ring-foreground/10 hover:ring-primary/40"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{osNumber(card.sale.number, card.item.kind)}</span>
                    <StagePill stage={card.item.stage} />
                  </span>
                  <span className="mt-1 block font-medium">{PRODUCTS[card.item.kind].label}</span>
                  <span className="block truncate text-sm">{graduate?.name ?? "Formando"}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {card.item.dropboxUrl ? "Arquivo do Dropbox no contrato" : "Sem arquivo do Dropbox"}
                    {" · prazo "}
                    {formatDay(card.sale.deadline)}
                  </span>
                  {card.item.returnNote && card.item.stage === "producao" ? (
                    <span className="mt-2 block text-xs text-amber-900">Voltou da conferência: {card.item.returnNote}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function toPatch(sale: Sale, itemId: string, dropboxUrl: string, tracking: string): ContractPatch {
  return {
    deadline: sale.deadline,
    payment: sale.payment,
    installments: sale.installments,
    discount: sale.discount,
    notes: sale.notes,
    clause: sale.clause,
    signatureGraduate: sale.signatureGraduate,
    signatureSeller: sale.signatureSeller,
    items: sale.items.map((item) => ({
      id: item.id,
      qty: item.qty,
      unitPrice: item.unitPrice,
      details: item.details,
      dropboxUrl: item.id === itemId ? dropboxUrl : item.dropboxUrl,
      tracking: item.id === itemId ? tracking : item.tracking,
    })),
  };
}

function ItemSheet({
  state,
  sale,
  item,
  onClose,
}: {
  state: State;
  sale: Sale;
  item: SaleItem;
  onClose: () => void;
}) {
  const { updateContract, advanceItem, returnItem } = useStore();
  const graduate = findGraduate(state, sale.graduateId);
  const seller = findSeller(state, sale.sellerId);
  const [link, setLink] = useState(item.dropboxUrl);
  const [tracking, setTracking] = useState(item.tracking);
  const [reason, setReason] = useState("");
  const product = PRODUCTS[item.kind];

  function saveLocal(): boolean {
    const result = updateContract(sale.id, toPatch(sale, item.id, link, tracking));
    if (!result.ok) {
      toast.error(result.message);
      return false;
    }
    return true;
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {product.label} · {graduate?.name ?? "Formando"}
          </SheetTitle>
          <SheetDescription>
            {osNumber(sale.number, item.kind)} · {seller?.name ?? "Vendedor"} · {STAGES[item.stage].label}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <p className="text-sm text-muted-foreground">{item.details || product.blurb}</p>
          {item.returnNote && item.stage === "producao" ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Voltou da conferência: {item.returnNote}
            </p>
          ) : null}
          <Field label="Link do Dropbox" hint="Compartilhado com qualquer pessoa. Entra no ZIP junto com o contrato.">
            <Input
              value={link}
              disabled={item.stage === "entregue"}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://www.dropbox.com/..."
              className="h-10"
            />
          </Field>
          {item.stage === "conferencia" || item.stage === "envio" || item.stage === "entregue" ? (
            <Field label="Rastreio">
              <Input value={tracking} onChange={(event) => setTracking(event.target.value)} className="h-10" placeholder="BR123456789BR" />
            </Field>
          ) : null}
          {item.stage === "conferencia" ? (
            <Field label="O que a conferência recusou">
              <Textarea value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
          ) : null}
          <div className="flex flex-col gap-2">
            {STAGES[item.stage].advance ? (
              <Button
                type="button"
                onClick={() => {
                  if (!saveLocal()) return;
                  const result = advanceItem(sale.id, item.id, tracking);
                  if (!result.ok) toast.error(result.message);
                  else {
                    toast.success(result.message);
                    onClose();
                  }
                }}
              >
                {STAGES[item.stage].advance}
              </Button>
            ) : null}
            {item.stage === "conferencia" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (!saveLocal()) return;
                  const result = returnItem(sale.id, item.id, reason);
                  if (!result.ok) toast.error(result.message);
                  else {
                    toast.success(result.message);
                    onClose();
                  }
                }}
              >
                Devolver para produção
              </Button>
            ) : null}
            <Link href={`/vendas/${sale.id}`} className={buttonVariants({ variant: "outline" })}>
              Abrir contrato
            </Link>
            <DownloadZipButton
              filename={`${sale.number}.zip`}
              prepare={() => {
                if (!saveLocal()) return null;
                const nextSale: Sale = {
                  ...sale,
                  items: sale.items.map((entry) =>
                    entry.id === item.id ? { ...entry, dropboxUrl: link.trim(), tracking } : entry,
                  ),
                };
                return zipRequestFromSale(state, nextSale);
              }}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
