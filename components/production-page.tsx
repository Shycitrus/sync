"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { DownloadZipButton } from "@/components/download-zip";
import { Choice } from "@/components/choice";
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
import { albumPace, albumPaceClass, albumPaceLabel, isAlbum } from "@/lib/album";
import { BOARD_STAGES, PRODUCTS, STAGES, isStage, osNumber } from "@/lib/catalog";
import { todayStamp } from "@/lib/dates";
import { downloadStudentFile } from "@/lib/files";
import { formatDay, formatMonth } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { ContractPatch, Sale, SaleItem, Stage, State } from "@/lib/types";
import { cn } from "@/lib/utils";
import { zipRequestFromSale } from "@/lib/zip-request";

type Card = { sale: Sale; item: SaleItem };
type SortKey = "az" | "antigo" | "novo";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "az", label: "A–Z" },
  { id: "antigo", label: "Mais antigo" },
  { id: "novo", label: "Mais novo" },
];

function monthKey(stamp: string): string {
  return stamp.slice(0, 7);
}

function byName(state: State, card: Card): string {
  return findGraduate(state, card.sale.graduateId)?.name ?? "";
}

function compareCards(state: State, sort: SortKey, a: Card, b: Card): number {
  const names = byName(state, a).localeCompare(byName(state, b), "pt-BR");
  const dates = a.sale.createdOn.localeCompare(b.sale.createdOn);
  if (sort === "az") return names || dates;
  if (sort === "antigo") return dates || names;
  return -dates || names;
}

export function ProductionPage() {
  const params = useSearchParams();
  const asked = params.get("etapa") ?? "";
  const initial: Stage = isStage(asked) ? asked : "producao";
  const { ready, state } = useStore();
  const [stage, setStage] = useState<Stage>(initial);
  const [school, setSchool] = useState("todas");
  const [month, setMonth] = useState("todos");
  const [sort, setSort] = useState<SortKey>("novo");
  const [openId, setOpenId] = useState<string | null>(null);
  if (!ready || !state) return <Pending />;

  const today = todayStamp();
  const cards: Card[] = state.sales.flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const inStage = cards.filter((card) => card.item.stage === stage);
  const schools = [...new Set(inStage.map((card) => findGraduate(state, card.sale.graduateId)?.institution ?? ""))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const months = [...new Set(inStage.map((card) => monthKey(card.sale.createdOn)))].sort();
  const schoolValue = school === "todas" || schools.includes(school) ? school : "todas";
  const monthValue = month === "todos" || months.includes(month) ? month : "todos";
  const visible = inStage.filter((card) => {
    const graduate = findGraduate(state, card.sale.graduateId);
    if (schoolValue !== "todas" && graduate?.institution !== schoolValue) return false;
    if (monthValue !== "todos" && monthKey(card.sale.createdOn) !== monthValue) return false;
    return true;
  });
  const buckets = new Map<string, Card[]>();
  for (const card of visible) {
    const key = monthKey(card.sale.createdOn);
    const list = buckets.get(key) ?? [];
    list.push(card);
    buckets.set(key, list);
  }
  const groups = [...buckets.keys()]
    .sort((a, b) => (sort === "novo" ? b.localeCompare(a) : a.localeCompare(b)))
    .map((key) => ({
      key,
      cards: (buckets.get(key) ?? []).sort((a, b) => compareCards(state, sort, a, b)),
    }));
  const selected = cards.find((card) => `${card.sale.id}:${card.item.id}` === openId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fila"
        title="Produção"
        description="Os itens ficam separados pelo mês da venda. O álbum e o álbum com estojo mudam de cor conforme o prazo de 3 meses."
      />

      <div className="flex gap-2 overflow-x-auto">
        {[...BOARD_STAGES, "entregue" as const].map((item) => (
          <Button
            key={item}
            type="button"
            variant={stage === item ? "default" : "outline"}
            onClick={() => setStage(item)}
          >
            {STAGES[item].label}
            <span className="tabular-nums">{cards.filter((card) => card.item.stage === item).length}</span>
          </Button>
        ))}
      </div>

      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2">
        <Field label="Escola">
          <Choice
            value={schoolValue}
            onValueChange={setSchool}
            options={[
              { value: "todas", label: "Todas as escolas" },
              ...schools.map((name) => ({ value: name, label: name })),
            ]}
          />
        </Field>
        <Field label="Mês">
          <Choice
            value={monthValue}
            onValueChange={setMonth}
            options={[
              { value: "todos", label: "Todos os meses" },
              ...months.map((value) => ({ value, label: formatMonth(`${value}-01`) })),
            ]}
          />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {SORTS.map((option) => (
            <Button
              key={option.id}
              type="button"
              variant={sort === option.id ? "default" : "outline"}
              onClick={() => setSort(option.id)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-emerald-600" />
          Álbum dentro do prazo
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-amber-500" />
          Chegando nos 3 meses
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-red-600" />
          Passou de 3 meses
        </li>
      </ul>

      {groups.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Nenhum item com esses filtros.
        </p>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="text-sm font-medium">{formatMonth(`${group.key}-01`)}</h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {group.cards.map((card) => {
                  const graduate = findGraduate(state, card.sale.graduateId);
                  const album = isAlbum(card.item.kind);
                  const pace = album ? albumPace(card.sale.createdOn, today) : null;
                  return (
                    <li key={card.item.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(`${card.sale.id}:${card.item.id}`)}
                        className={cn(
                          "h-full w-full rounded-lg p-3 text-left ring-1 hover:ring-2",
                          pace ? albumPaceClass(pace) : "bg-card ring-foreground/10",
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">{osNumber(card.sale.number, card.item.kind)}</span>
                          <StagePill stage={card.item.stage} />
                        </span>
                        <span className="mt-1 block font-medium">{PRODUCTS[card.item.kind].label}</span>
                        <span className="block truncate text-sm">{graduate?.name ?? "Formando"}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {graduate?.institution || "Sem escola"}
                          {card.sale.digital ? " · arquivo digital" : ""}
                        </span>
                        <span className="mt-1 block truncate text-xs">
                          {graduate?.fileName || "Sem arquivo do cadastro"}
                        </span>
                        {pace ? (
                          <span className="mt-2 block text-xs font-medium">{albumPaceLabel(pace)}</span>
                        ) : null}
                        {card.item.returnNote && card.item.stage === "producao" ? (
                          <span className="mt-2 block text-xs text-amber-950">
                            Voltou da conferência: {card.item.returnNote}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {selected ? (
        <ItemSheet
          key={selected.item.id}
          state={state}
          sale={selected.sale}
          item={selected.item}
          today={today}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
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
  today,
  onClose,
}: {
  state: State;
  sale: Sale;
  item: SaleItem;
  today: string;
  onClose: () => void;
}) {
  const { updateContract, advanceItem, returnItem } = useStore();
  const graduate = findGraduate(state, sale.graduateId);
  const seller = findSeller(state, sale.sellerId);
  const [link, setLink] = useState(item.dropboxUrl);
  const [tracking, setTracking] = useState(item.tracking);
  const [reason, setReason] = useState("");
  const product = PRODUCTS[item.kind];
  const pace = isAlbum(item.kind) ? albumPace(sale.createdOn, today) : null;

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
          <p className="text-sm">
            Escola {graduate?.institution || "não informada"} · venda em {formatDay(sale.createdOn)}
            {sale.digital ? " · arquivo digital" : ""}
          </p>
          {pace ? (
            <p className={cn("rounded-lg px-3 py-2 text-sm ring-1", albumPaceClass(pace))}>
              {albumPaceLabel(pace)}. O prazo do álbum conta 3 meses a partir da venda.
            </p>
          ) : null}
          {item.returnNote && item.stage === "producao" ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Voltou da conferência: {item.returnNote}
            </p>
          ) : null}
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <p className="font-medium">Arquivo do cadastro</p>
            <p className="mt-1 break-all text-muted-foreground">{graduate?.fileName || "Nenhum arquivo enviado."}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!graduate) return;
              void downloadStudentFile(graduate.id, graduate.fileName).then((status) => {
                if (status === "saved") toast.success("Arquivo baixado.");
                else if (status === "example") {
                  toast.message("Este exemplo só guarda o nome do arquivo. No cadastro de verdade, o arquivo fica neste navegador.");
                } else toast.error("Nenhum arquivo neste cadastro.");
              });
            }}
          >
            Baixar arquivo do aluno
          </Button>
          <Field label="Link do Dropbox" hint="Opcional. Entra no ZIP junto com o contrato.">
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
            {item.kind === "album" || item.kind === "album_estojo" || item.kind === "revista" || item.kind === "foto_tela" ? (
              <Link href={`/montagens/${item.id}`} className={buttonVariants({ variant: "outline" })}>
                Abrir montagem
              </Link>
            ) : null}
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
