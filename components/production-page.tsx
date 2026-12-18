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
import { PRODUCT_ORDER, PRODUCTS, STAGES, STUDIO, isStage, osNumber } from "@/lib/catalog";
import { buildProductionReport } from "@/lib/report-xlsx";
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
  const initial: Stage = isStage(asked) && asked !== "venda" ? asked : "producao";
  const { ready, state } = useStore();
  const [stage, setStage] = useState<Stage>(initial);
  const [school, setSchool] = useState("todas");
  const [year, setYear] = useState("todos");
  const [month, setMonth] = useState("todos");
  const [contract, setContract] = useState("");
  const [person, setPerson] = useState("");
  const [itemKind, setItemKind] = useState("todos");
  const [sort, setSort] = useState<SortKey>("novo");
  const [openId, setOpenId] = useState<string | null>(null);
  if (!ready || !state) return <Pending />;
  const current = state;

  const today = todayStamp();
  const cards: Card[] = state.sales.flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const schools = [...new Set(cards.map((card) => findGraduate(current, card.sale.graduateId)?.institution ?? ""))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const years = [...new Set(cards.map((card) => card.sale.createdOn.slice(0, 4)))].sort();
  const months = [...new Set(cards.map((card) => monthKey(card.sale.createdOn)))]
    .filter((value) => year === "todos" || value.startsWith(year))
    .sort();
  const schoolValue = school === "todas" || schools.includes(school) ? school : "todas";
  const yearValue = year === "todos" || years.includes(year) ? year : "todos";
  const monthValue = month === "todos" || months.includes(month) ? month : "todos";
  const contractQuery = contract.trim().toLocaleLowerCase("pt-BR");
  const personQuery = person.trim().toLocaleLowerCase("pt-BR");
  function matches(card: Card): boolean {
    const graduate = findGraduate(current, card.sale.graduateId);
    if (schoolValue !== "todas" && graduate?.institution !== schoolValue) return false;
    if (yearValue !== "todos" && !card.sale.createdOn.startsWith(yearValue)) return false;
    if (monthValue !== "todos" && monthKey(card.sale.createdOn) !== monthValue) return false;
    if (contractQuery && !card.sale.number.toLocaleLowerCase("pt-BR").includes(contractQuery)) return false;
    if (personQuery && !(graduate?.name ?? "").toLocaleLowerCase("pt-BR").includes(personQuery)) return false;
    if (itemKind !== "todos" && card.item.kind !== itemKind) return false;
    return true;
  }
  const filtered = cards.filter((card) => matches(card));
  const inStage = filtered.filter((card) => card.item.stage === stage);
  const visible = inStage;
  const publishedLoose = state.montages.filter((montage) => {
    if (montage.published !== true) return false;
    if (montage.kind !== "album" && montage.kind !== "album_estojo" && montage.kind !== "diploma") return false;
    const linked = state.sales.some((sale) =>
      sale.items.some((item) => item.id === montage.itemId || item.id === montage.id),
    );
    if (linked) return false;
    if (itemKind !== "todos" && montage.kind !== itemKind) return false;
    if (schoolValue !== "todas" || yearValue !== "todos" || monthValue !== "todos" || contractQuery) return false;
    if (personQuery && !(montage.title ?? "").toLocaleLowerCase("pt-BR").includes(personQuery)) return false;
    return true;
  });
  const loose = stage === "producao" ? publishedLoose : [];

  async function exportSheet() {
    const albums = filtered.filter((card) => isAlbum(card.item.kind));
    const schoolsInSheet = [...new Set(albums.map((card) => findGraduate(current, card.sale.graduateId)?.institution ?? "").filter(Boolean))];
    const unidade = schoolValue !== "todas" ? schoolValue : schoolsInSheet.length === 1 ? schoolsInSheet[0] : "Todas";
    const rows = albums
      .map((card) => {
        const graduate = findGraduate(current, card.sale.graduateId);
        const montage = current.montages.find((entry) => entry.itemId === card.item.id);
        const photos = montage?.photos.length ?? 0;
        return {
          name: (graduate?.name ?? "Formando").toLocaleUpperCase("pt-BR"),
          files: photos > 0 ? photos : graduate?.fileName ? 1 : 0,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const blob = await buildProductionReport({
      empresa: STUDIO.trade,
      unidade,
      data: formatDay(today),
      rows,
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const slug = unidade
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    anchor.href = url;
    anchor.download = `relatorio-${slug || "producao"}-${today}.xlsx`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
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
        description="Filtre por escola, contrato, formando, item, mês ou ano. A planilha segue o relatório de álbuns: empresa, unidade, data, quantidades e o nome de cada um."
        actions={
          <Button type="button" variant="outline" onClick={() => void exportSheet()}>
            Gerar planilha
          </Button>
        }
      />

      <div className="flex gap-2 overflow-x-auto">
        {(["producao", "conferencia", "envio", "entregue"] as const).map((item) => (
          <Button
            key={item}
            type="button"
            variant={stage === item ? "default" : "outline"}
            onClick={() => setStage(item)}
          >
            {STAGES[item].label}
            <span className="tabular-nums">
              {filtered.filter((card) => card.item.stage === item).length + (item === "producao" ? publishedLoose.length : 0)}
            </span>
          </Button>
        ))}
      </div>

      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-3">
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
        <Field label="Ano">
          <Choice
            value={yearValue}
            onValueChange={setYear}
            options={[
              { value: "todos", label: "Todos os anos" },
              ...years.map((value) => ({ value, label: value })),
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
        <Field label="Número do contrato">
          <Input value={contract} onChange={(event) => setContract(event.target.value)} placeholder="Número" className="h-10" />
        </Field>
        <Field label="Nome do formando">
          <Input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Nome" className="h-10" />
        </Field>
        <Field label="Item vendido">
          <Choice
            value={itemKind}
            onValueChange={setItemKind}
            options={[
              { value: "todos", label: "Todos os itens" },
              ...PRODUCT_ORDER.map((kind) => ({ value: kind, label: PRODUCTS[kind].label })),
            ]}
          />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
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

      {loose.length > 0 ? (
        <section>
          <h2 className="text-sm font-medium">Publicados na montagem</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {loose.map((montage) => (
              <li key={montage.id}>
                <Link
                  href={`/montagens/${montage.id}`}
                  className="block h-full rounded-lg bg-card p-3 ring-1 ring-foreground/10 hover:ring-2"
                >
                  <span className="text-xs text-muted-foreground">Sem contrato</span>
                  <span className="mt-1 block font-medium">{PRODUCTS[montage.kind ?? "album"].label}</span>
                  <span className="block truncate text-sm">{montage.title || "Montagem livre"}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {montage.kind === "diploma"
                      ? "Arquivo enviado · abrir montagem"
                      : `${montage.photos.length} foto${montage.photos.length === 1 ? "" : "s"} · abrir montagem`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {groups.length === 0 && loose.length === 0 ? (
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
                  const graduate = findGraduate(current, card.sale.graduateId);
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
                  toast.message("O nome do arquivo está no cadastro, mas o arquivo em si não está neste navegador. Envie de novo.");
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
            {item.kind === "album" || item.kind === "album_estojo" || item.kind === "revista" || item.kind === "diploma" ? (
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
