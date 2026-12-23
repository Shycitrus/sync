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
import { downloadStudentFile, loadDiplomaFile } from "@/lib/files";
import { formatDay, formatMonth } from "@/lib/format";
import { findGraduate, findSeller, unitIdOf, unitLabel } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { ContractPatch, Montage, Sale, SaleItem, Stage, State } from "@/lib/types";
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
  const { ready, state, viewerId, createGroup } = useStore();
  const [stage, setStage] = useState<Stage>(initial);
  const [school, setSchool] = useState("todas");
  const [year, setYear] = useState("todos");
  const [month, setMonth] = useState("todos");
  const [contract, setContract] = useState("");
  const [person, setPerson] = useState("");
  const [itemKind, setItemKind] = useState("todos");
  const [sort, setSort] = useState<SortKey>("novo");
  const [openId, setOpenId] = useState<string | null>(null);
  const [looseId, setLooseId] = useState<string | null>(null);
  const [activeTag, setActiveTag] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupMonth, setGroupMonth] = useState(() => todayStamp().slice(0, 7));
  const [groupPick, setGroupPick] = useState<string[]>([]);
  if (!ready || !state) return <Pending />;
  const current = state;

  const today = todayStamp();
  const cards: Card[] = state.sales.filter((sale) => sale.cancelled !== true).flatMap((sale) => sale.items.map((item) => ({ sale, item })));
  const schools = [...new Map(
    cards.flatMap((card) => {
      const graduate = findGraduate(current, card.sale.graduateId);
      const id = unitIdOf(graduate);
      return id ? [[id, unitLabel(graduate)] as const] : [];
    }),
  ).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const years = [...new Set(cards.map((card) => card.sale.createdOn.slice(0, 4)))].sort();
  const months = [...new Set(cards.map((card) => monthKey(card.sale.createdOn)))]
    .filter((value) => year === "todos" || value.startsWith(year))
    .sort();
  const schoolValue = school === "todas" || schools.some(([id]) => id === school) ? school : "todas";
  const yearValue = year === "todos" || years.includes(year) ? year : "todos";
  const monthValue = month === "todos" || months.includes(month) ? month : "todos";
  const contractQuery = contract.trim().toLocaleLowerCase("pt-BR");
  const personQuery = person.trim().toLocaleLowerCase("pt-BR");
  function matches(card: Card): boolean {
    const graduate = findGraduate(current, card.sale.graduateId);
    if (schoolValue !== "todas" && unitIdOf(graduate) !== schoolValue) return false;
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
    const linked = state.sales.filter((sale) => sale.cancelled !== true).some((sale) =>
      sale.items.some((item) => item.id === montage.itemId || item.id === montage.id),
    );
    if (linked) return false;
    if (itemKind !== "todos" && montage.kind !== itemKind) return false;
    if (schoolValue !== "todas" || yearValue !== "todos" || monthValue !== "todos" || contractQuery) return false;
    if (personQuery && !(montage.title ?? "").toLocaleLowerCase("pt-BR").includes(personQuery)) return false;
    return true;
  });
  const loose = stage === "producao" ? publishedLoose : [];
  function tagged(tags: string[] | undefined): boolean {
    if (!activeTag) return true;
    return (tags ?? []).some((item) => item.toLocaleLowerCase("pt-BR") === activeTag.toLocaleLowerCase("pt-BR"));
  }
  const looseShown = loose.filter((montage) => tagged(montage.tags));
  const tagNames = [...new Set([...visible.flatMap((card) => card.item.tags ?? []), ...loose.flatMap((montage) => montage.tags ?? [])])].sort(
    (a, b) => a.localeCompare(b, "pt-BR"),
  );

  async function exportSheet() {
    const albums = filtered.filter((card) => isAlbum(card.item.kind));
    const unitsInSheet = [...new Set(albums.map((card) => unitLabel(findGraduate(current, card.sale.graduateId))).filter((label) => label !== "Sem unidade"))];
    const selectedUnit = schools.find(([id]) => id === schoolValue)?.[1];
    const unidade = schoolValue !== "todas" && selectedUnit ? selectedUnit : unitsInSheet.length === 1 ? unitsInSheet[0] : "Todas";
    const rows = albums
      .map((card) => {
        const graduate = findGraduate(current, card.sale.graduateId);
        const montage = current.montages.find((entry) => entry.itemId === card.item.id);
        const photos = montage?.photos.length ?? 0;
        return {
          name: (graduate?.name ?? "Formando").toLocaleUpperCase("pt-BR"),
          files: photos > 0 ? photos : card.item.fileName || graduate?.fileName ? 1 : 0,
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
  const groupedIds = new Set((state.groups ?? []).flatMap((group) => group.itemIds));
  const board = visible.filter(
    (card) =>
      tagged(card.item.tags) && (stage !== "producao" || !isAlbum(card.item.kind) || !groupedIds.has(card.item.id)),
  );
  const shownGroups =
    stage === "producao"
      ? (state.groups ?? [])
          .map((group) => ({
            group,
            cards: visible.filter((card) => group.itemIds.includes(card.item.id) && tagged(card.item.tags)),
          }))
          .filter((entry) => entry.cards.length > 0)
      : [];
  const albumQueue = cards.filter((card) => card.item.stage === "producao" && isAlbum(card.item.kind));
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  const canGroup = viewer?.role === "admin" || viewer?.role === "operador";
  const looseByMonth = new Map<string, Montage[]>();
  for (const montage of looseShown) {
    const key = monthKey(montage.publishedOn || today);
    const list = looseByMonth.get(key) ?? [];
    list.push(montage);
    looseByMonth.set(key, list);
  }
  const buckets = new Map<string, Card[]>();
  for (const card of board) {
    const key = monthKey(card.sale.createdOn);
    const list = buckets.get(key) ?? [];
    list.push(card);
    buckets.set(key, list);
  }
  const groups = [...new Set([...buckets.keys(), ...looseByMonth.keys()])]
    .sort((a, b) => (sort === "novo" ? b.localeCompare(a) : a.localeCompare(b)))
    .map((key) => ({
      key,
      cards: (buckets.get(key) ?? []).sort((a, b) => compareCards(state, sort, a, b)),
      loose: looseByMonth.get(key) ?? [],
    }));
  const selected = cards.find((card) => `${card.sale.id}:${card.item.id}` === openId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fila"
        title="Produção"
        description="Fila, grupos e planilha."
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

      {tagNames.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={activeTag === "" ? "default" : "outline"} onClick={() => setActiveTag("")}>
            Todas as tags
          </Button>
          {tagNames.map((name) => (
            <Button key={name} type="button" size="sm" variant={activeTag === name ? "default" : "outline"} onClick={() => setActiveTag(name)}>
              {name}
            </Button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Unidade">
          <Choice
            value={schoolValue}
            onValueChange={setSchool}
            options={[
              { value: "todas", label: "Todas as unidades" },
              ...schools.map(([id, label]) => ({ value: id, label })),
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

      {stage === "producao" && canGroup ? (
        <form
          className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
          onSubmit={(event) => {
            event.preventDefault();
            const result = createGroup(groupName, groupMonth, groupPick);
            if (!result.ok) toast.error(result.message);
            else {
              toast.success(result.message);
              setGroupName("");
              setGroupPick([]);
            }
          }}
        >
          <h2 className="text-sm font-medium">Novo grupo</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome">
              <Input value={groupName} onChange={(event) => setGroupName(event.target.value)} className="h-10" placeholder="Adventista" />
            </Field>
            <Field label="Mês">
              <Input type="month" value={groupMonth} onChange={(event) => setGroupMonth(event.target.value)} className="h-10" />
            </Field>
          </div>
          {albumQueue.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum álbum em produção.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {albumQueue.map((card) => {
                const graduate = findGraduate(current, card.sale.graduateId);
                return (
                  <li key={card.item.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={groupPick.includes(card.item.id)}
                        onChange={(event) =>
                          setGroupPick((currentPick) =>
                            event.target.checked
                              ? [...currentPick, card.item.id]
                              : currentPick.filter((id) => id !== card.item.id),
                          )
                        }
                      />
                      <span className="truncate">
                        {unitLabel(graduate)} · {graduate?.name ?? "Formando"}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <Button type="submit" variant="outline">
            Criar grupo
          </Button>
        </form>
      ) : null}

      {shownGroups.length > 0 ? (
        <div className="space-y-4">
          {shownGroups.map(({ group, cards: groupCards }) => (
            <section key={group.id}>
              <h2 className="text-sm font-medium">
                {group.name} · {formatMonth(`${group.month}-01`)}
              </h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {groupCards.map((card) => {
                  const graduate = findGraduate(current, card.sale.graduateId);
                  const pace = albumPace(card.sale.createdOn, today);
                  return (
                    <li key={card.item.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(`${card.sale.id}:${card.item.id}`)}
                        className={cn("h-full w-full rounded-lg p-3 text-left ring-1 hover:ring-2", albumPaceClass(pace))}
                      >
                        <span className="text-xs text-muted-foreground">{osNumber(card.sale.number, card.item.kind)}</span>
                        <span className="mt-1 block font-medium">{PRODUCTS[card.item.kind].label}</span>
                        <span className="block truncate text-sm">{graduate?.name ?? "Formando"}</span>
                        <span className="block truncate text-xs text-muted-foreground">{unitLabel(graduate)}</span>
                        <span className="mt-2 block text-xs font-medium">{albumPaceLabel(pace)}</span>
                        <TagLine tags={card.item.tags} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      {groups.length === 0 && shownGroups.length === 0 ? (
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
                          {unitLabel(graduate)}
                          {card.sale.digital ? " · arquivo digital" : ""}
                        </span>
                        <span className="mt-1 block truncate text-xs">
                          {card.item.fileName || graduate?.fileName || formatDay(card.sale.createdOn)}
                        </span>
                        {pace ? (
                          <span className="mt-2 block text-xs font-medium">{albumPaceLabel(pace)}</span>
                        ) : null}
                        {card.item.returnNote && card.item.stage === "producao" ? (
                          <span className="mt-2 block text-xs text-amber-950">
                            Voltou da conferência: {card.item.returnNote}
                          </span>
                        ) : null}
                        <TagLine tags={card.item.tags} />
                      </button>
                    </li>
                  );
                })}
                {group.loose.map((montage) => (
                  <li key={montage.id}>
                    <button
                      type="button"
                      onClick={() => setLooseId(montage.id)}
                      className="h-full w-full rounded-lg bg-card p-3 text-left ring-1 ring-foreground/10 hover:ring-2"
                    >
                      <span className="text-xs text-muted-foreground">Sem contrato</span>
                      <span className="mt-1 block font-medium">{PRODUCTS[montage.kind ?? "album"].label}</span>
                      <span className="block truncate text-sm">{montage.title || "Montagem"}</span>
                      <TagLine tags={montage.tags} />
                    </button>
                  </li>
                ))}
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
      {looseId ? (
        <LooseSheet state={state} montageId={looseId} onClose={() => setLooseId(null)} />
      ) : null}
    </div>
  );
}

function toPatch(sale: Sale, itemId: string, tracking: string): ContractPatch {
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
      dropboxUrl: item.dropboxUrl,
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
  const { updateContract, advanceItem, returnItem, setTags } = useStore();
  const graduate = findGraduate(state, sale.graduateId);
  const seller = findSeller(state, sale.sellerId);
  const [tracking, setTracking] = useState(item.tracking);
  const [reason, setReason] = useState("");
  const product = PRODUCTS[item.kind];
  const pace = isAlbum(item.kind) ? albumPace(sale.createdOn, today) : null;

  function saveLocal(): boolean {
    const result = updateContract(sale.id, toPatch(sale, item.id, tracking));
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
          <p className="text-sm">
            {unitLabel(graduate)} · venda {formatDay(sale.createdOn)} · entrou em {formatDay(item.updatedOn)}
          </p>
          <p className="text-sm">Enviado por {seller?.name ?? "—"}{item.fileName ? ` · ${item.fileName}` : ""}</p>
          <TagEditor
            tags={item.tags ?? []}
            onChange={(tags) => {
              const result = setTags({ saleId: sale.id, itemId: item.id, tags });
              if (!result.ok) toast.error(result.message);
            }}
          />
          {pace ? <p className={cn("rounded-lg px-3 py-2 text-sm ring-1", albumPaceClass(pace))}>{albumPaceLabel(pace)}</p> : null}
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
          {item.fileName ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void downloadStudentFile(`item/${sale.id}-${item.kind}`, item.fileName ?? "").then((status) => {
                  if (status === "saved") toast.success("Arquivo baixado.");
                  else toast.error("O arquivo deste item não está neste navegador.");
                });
              }}
            >
              Baixar arquivo do item
            </Button>
          ) : null}
          {item.dropboxUrl ? (
            <p className="text-sm">
              Dropbox da venda{" "}
              <a href={item.dropboxUrl} className="break-all text-primary" target="_blank" rel="noreferrer">
                {item.dropboxUrl}
              </a>
            </p>
          ) : null}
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
                  items: sale.items.map((entry) => (entry.id === item.id ? { ...entry, tracking } : entry)),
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

function LooseSheet({ state, montageId, onClose }: { state: State; montageId: string; onClose: () => void }) {
  const { setTags } = useStore();
  const montage = state.montages.find((entry) => entry.id === montageId);
  if (!montage) return null;
  const author = findSeller(state, montage.authorId ?? "");
  const kind = montage.kind ?? "album";
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {PRODUCTS[kind].label} · {montage.title || "Montagem"}
          </SheetTitle>
          <SheetDescription>
            {author?.name ?? "Sem registro de quem enviou"}
            {montage.publishedOn ? ` · ${formatDay(montage.publishedOn)}` : ""}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-2 px-4 pb-6">
          <p className="text-sm text-muted-foreground">
            {kind === "diploma" ? "Arquivo do diploma." : `${montage.photos.length} fotos.`}
          </p>
          <TagEditor
            tags={montage.tags ?? []}
            onChange={(tags) => {
              const result = setTags({ montageId: montage.id, tags });
              if (!result.ok) toast.error(result.message);
            }}
          />
          {kind === "diploma" ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void loadDiplomaFile(montage.id).then((file) => {
                  if (!file) {
                    toast.error("O arquivo não está neste navegador.");
                    return;
                  }
                  const url = URL.createObjectURL(file.blob);
                  const anchor = document.createElement("a");
                  anchor.href = url;
                  anchor.download = file.name || "diploma";
                  document.body.append(anchor);
                  anchor.click();
                  anchor.remove();
                });
              }}
            >
              Baixar diploma
            </Button>
          ) : null}
          <Link href={`/montagens/${montage.id}`} className={buttonVariants({ variant: "outline" })}>
            Abrir montagem
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function TagLine({ tags }: { tags?: string[] }) {
  if (!tags || tags.length === 0) return null;
  return (
    <span className="mt-2 flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
          {tag}
        </span>
      ))}
    </span>
  );
}

function TagEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.trim()) return;
        onChange([...tags, draft]);
        setDraft("");
      }}
    >
      <div className="flex flex-wrap gap-1">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            className="rounded-full bg-muted px-2 py-0.5 text-xs"
            onClick={() => onChange(tags.filter((item) => item !== tag))}
          >
            {tag} ×
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Nova tag" className="h-10" aria-label="Nova tag" />
        <Button type="submit" variant="outline" className="h-10 px-3">
          Marcar
        </Button>
      </div>
    </form>
  );
}
