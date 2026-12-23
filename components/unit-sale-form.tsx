"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AwardIcon, BookOpenIcon, FrameIcon, NewspaperIcon, PackageIcon } from "lucide-react";
import { toast } from "sonner";
import { Choice } from "@/components/choice";
import { Field, Money, PageHeader, Pending } from "@/components/bits";
import { DropboxPick } from "@/components/dropbox-pick";
import { StudentFileField } from "@/components/student-file";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENTS, PRODUCT_ORDER, PRODUCTS } from "@/lib/catalog";
import { addDays, todayStamp } from "@/lib/dates";
import { saveStudentFile } from "@/lib/files";
import { formatDay, moneyInput, parseDecimal } from "@/lib/format";
import { priceFor } from "@/lib/prices";
import { useStore } from "@/lib/store";
import type { ItemKind, Payment, PriceBook, State, UnitSaleInput } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS = {
  album: BookOpenIcon,
  diploma: AwardIcon,
  foto_tela: FrameIcon,
  revista: NewspaperIcon,
  album_estojo: PackageIcon,
} as const;

type ItemDraft = {
  on: boolean;
  qty: string;
  price: string;
  details: string;
  dropbox: string;
};

function textPrice(value: number | null): string {
  return value === null ? "" : moneyInput(value);
}

function blankItems(book: PriceBook, sellerId: string): Record<ItemKind, ItemDraft> {
  return Object.fromEntries(
    PRODUCT_ORDER.map((kind) => [
      kind,
      {
        on: false,
        qty: "1",
        price: textPrice(priceFor(book, sellerId, kind)),
        details: "",
        dropbox: "",
      },
    ]),
  ) as Record<ItemKind, ItemDraft>;
}

export function UnitSaleForm() {
  const params = useSearchParams();
  const preset = params.get("unidade") ?? "";
  const { ready, state, placeUnitSale, viewerId } = useStore();
  if (!ready || !state) return <Pending label="Abrindo a venda…" />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (!viewer || (viewer.role !== "vendedor" && viewer.role !== "admin")) {
    return (
      <PageHeader
        eyebrow="Unidade"
        title="Venda da unidade"
        description="A venda fica no login de vendedor ou admin. Entre com um desses logins para registrar."
      />
    );
  }
  return <UnitSaleEditor key={`${viewer.id}:${preset || "nova"}`} state={state} preset={preset} sellerId={viewer.id} placeUnitSale={placeUnitSale} />;
}

function UnitSaleEditor({
  state,
  preset,
  sellerId,
  placeUnitSale,
}: {
  state: State;
  preset: string;
  sellerId: string;
  placeUnitSale: (input: UnitSaleInput) => {
    ok: boolean;
    message: string;
    data?: { saleIds: string[]; unitId: string };
  };
}) {
  const router = useRouter();
  const units = state.units ?? [];
  const sold = useMemo(() => new Set(state.sales.map((sale) => sale.graduateId)), [state.sales]);
  const [unitId, setUnitId] = useState(units.some((unit) => unit.id === preset) ? preset : units[0]?.id ?? "");
  const [items, setItems] = useState(() => blankItems(state.prices, sellerId));
  const [files, setFiles] = useState<Record<string, Partial<Record<ItemKind, File | null>>>>({});
  const [personal, setPersonal] = useState<Record<string, File | null>>({});
  const [deadline, setDeadline] = useState(addDays(todayStamp(), 21));
  const [payment, setPayment] = useState<Payment>("pix");
  const [installments, setInstallments] = useState("1");
  const [discount, setDiscount] = useState("");
  const [notes, setNotes] = useState("");
  const [digital, setDigital] = useState(false);
  const [digitalPrice, setDigitalPrice] = useState(() => textPrice(priceFor(state.prices, sellerId, "digital")));
  const [error, setError] = useState("");

  const unit = units.find((entry) => entry.id === unitId) ?? null;
  const people = unit
    ? state.graduates.filter(
        (graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn && !sold.has(graduate.id),
      )
    : [];

  function updateItem(kind: ItemKind, patch: Partial<ItemDraft>) {
    setItems((current) => ({ ...current, [kind]: { ...current[kind], ...patch } }));
  }

  const selected = PRODUCT_ORDER.filter((kind) => items[kind].on);
  let gross = 0;
  for (const kind of selected) {
    const price = parseDecimal(items[kind].price) ?? 0;
    const qty = Number(items[kind].qty) || 0;
    gross += price * qty;
  }
  if (digital) gross += parseDecimal(digitalPrice) ?? 0;
  const discountValue = discount.trim() ? parseDecimal(discount) ?? 0 : 0;
  const priceOpen =
    selected.some((kind) => parseDecimal(items[kind].price) === null) ||
    (digital && parseDecimal(digitalPrice) === null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!unit) {
      setError("Escolha a unidade da venda.");
      return;
    }
    if (people.length === 0) {
      setError("Cadastre os formandos da unidade antes de vender.");
      return;
    }
    const payloadItems: UnitSaleInput["items"] = [];
    for (const kind of PRODUCT_ORDER) {
      const draft = items[kind];
      if (!draft.on) continue;
      const qty = Number(draft.qty);
      const unitPrice = parseDecimal(draft.price);
      if (!draft.price.trim()) {
        setError(`O preço de ${PRODUCTS[kind].label} está a definir. O admin precisa gravar esse valor.`);
        return;
      }
      if (unitPrice === null) {
        setError(`O preço de ${PRODUCTS[kind].label} não está válido.`);
        return;
      }
      for (const person of people) {
        if (!files[person.id]?.[kind]) {
          setError(`Envie o arquivo de ${PRODUCTS[kind].label} de ${person.name}.`);
          return;
        }
      }
      payloadItems.push({
        kind,
        qty,
        unitPrice,
        details: draft.details,
        dropboxUrl: draft.dropbox,
      });
    }
    const discountNumber = discount.trim() ? parseDecimal(discount) : 0;
    if (discountNumber === null) {
      setError("O desconto não está válido.");
      return;
    }
    const digitalNumber = digital ? parseDecimal(digitalPrice) : 0;
    if (digital && !digitalPrice.trim()) {
      setError("O preço do arquivo digital está a definir. O admin precisa gravar esse valor.");
      return;
    }
    if (digitalNumber === null) {
      setError("O preço do arquivo digital não está válido.");
      return;
    }
    const result = placeUnitSale({
      sellerId,
      unitId: unit.id,
      deadline,
      payment,
      installments: Number(installments),
      discount: discountNumber,
      notes,
      digital,
      digitalPrice: digitalNumber,
      items: payloadItems,
      graduates: people.map((person) => ({
        graduateId: person.id,
        fileName: personal[person.id]?.name ?? "",
        items: payloadItems.map((item) => ({
          kind: item.kind,
          fileName: files[person.id]?.[item.kind]?.name ?? "",
        })),
      })),
    });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const saleIds = result.data?.saleIds ?? [];
    for (const [index, person] of people.entries()) {
      const saleId = saleIds[index];
      const own = personal[person.id];
      if (own) {
        try {
          await saveStudentFile(person.id, own);
        } catch {
          toast.error(`A venda entrou, mas o arquivo pessoal de ${person.name} não ficou salvo neste navegador.`);
        }
      }
      if (!saleId) continue;
      for (const kind of PRODUCT_ORDER) {
        const attached = files[person.id]?.[kind];
        if (!items[kind].on || !attached) continue;
        try {
          await saveStudentFile(`item/${saleId}-${kind}`, attached);
        } catch {
          toast.error(`A venda entrou, mas o arquivo de ${PRODUCTS[kind].label} de ${person.name} não ficou salvo neste navegador.`);
        }
      }
    }
    toast.success(result.message);
    router.push(saleIds[0] ? `/vendas/${saleIds[0]}` : "/vendas");
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <PageHeader
        eyebrow="Unidade"
        title="Venda da unidade"
        description="A venda cobre os formandos da escola e da data de colação. Cada um fica com o próprio contrato, os itens e o preço deste momento."
      />

      <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <Field label="Unidade">
          <Choice
            label="Unidade"
            value={unitId}
            onValueChange={setUnitId}
            options={units.map((entry) => ({
              value: entry.id,
              label: `${entry.school} · ${formatDay(entry.ceremonyOn)}`,
            }))}
          />
        </Field>
        {units.length === 0 ? <p className="text-sm text-muted-foreground">Cadastre a unidade e os formandos antes de vender.</p> : null}
        {unit && people.length === 0 ? (
          <p className="text-sm text-muted-foreground">Os formandos desta unidade já têm contrato, ou ainda não foram cadastrados.</p>
        ) : null}
        {people.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {people.map((person) => (
              <li key={person.id}>
                {person.contractNumber ?? "Sem número"} · {person.name}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">Itens da formatura</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cada item incluído precisa do arquivo de cada formando.</p>
        </div>
        <div className="grid gap-3">
          {PRODUCT_ORDER.map((kind) => {
            const product = PRODUCTS[kind];
            const draft = items[kind];
            const listed = priceFor(state.prices, sellerId, kind);
            const Icon = ICONS[kind];
            return (
              <article
                key={kind}
                className={cn("rounded-xl bg-card p-4 ring-1", draft.on ? "ring-primary/50" : "ring-foreground/10")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon className="size-4" />
                    </span>
                    <span>
                      <span className="block font-medium">{product.label}</span>
                      <span className="block text-sm text-muted-foreground">
                        {product.blurb}
                        {" · "}
                        {listed === null ? "A definir" : <>tabela <Money value={listed} /></>}
                      </span>
                    </span>
                  </div>
                  <Button type="button" variant={draft.on ? "secondary" : "outline"} onClick={() => updateItem(kind, { on: !draft.on })}>
                    {draft.on ? "Tirar" : "Incluir"}
                  </Button>
                </div>
                {draft.on ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Quantidade">
                      <Input inputMode="numeric" value={draft.qty} onChange={(event) => updateItem(kind, { qty: event.target.value })} className="h-10" />
                    </Field>
                    <Field label="Preço">
                      <Input
                        inputMode="decimal"
                        value={draft.price}
                        placeholder="A definir"
                        readOnly={listed === null}
                        onChange={(event) => updateItem(kind, { price: event.target.value })}
                        className="h-10"
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Personalização" hint="Capa, páginas, nome no diploma, tamanho da tela">
                        <Input value={draft.details} onChange={(event) => updateItem(kind, { details: event.target.value })} className="h-10" />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Link do Dropbox" hint="Opcional. Escolha a pasta ou cole o link.">
                        <Input
                          value={draft.dropbox}
                          onChange={(event) => updateItem(kind, { dropbox: event.target.value })}
                          className="h-10"
                          placeholder="https://www.dropbox.com/..."
                        />
                        <DropboxPick mode="link" onLink={(url) => updateItem(kind, { dropbox: url })} />
                      </Field>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <label className="flex items-start gap-3">
            <Checkbox className="mt-0.5" checked={digital} onCheckedChange={(value) => setDigital(value === true)} />
            <span>
              <span className="block font-medium">Arquivo digital</span>
              <span className="block text-sm text-muted-foreground">Entra no total. Não vai para a fila.</span>
            </span>
          </label>
          {digital ? (
            <div className="mt-3 max-w-xs">
              <Field label="Preço do arquivo digital">
                <Input
                  inputMode="decimal"
                  value={digitalPrice}
                  placeholder="A definir"
                  readOnly={priceFor(state.prices, sellerId, "digital") === null}
                  onChange={(event) => setDigitalPrice(event.target.value)}
                  className="h-10"
                />
              </Field>
            </div>
          ) : null}
        </div>
      </section>

      {people.map((person) => (
        <section key={person.id} className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">
            {person.contractNumber ?? "Sem número"} · {person.name}
          </h2>
          <StudentFileField
            existingName={person.fileName || undefined}
            file={personal[person.id] ?? null}
            onFile={(file) => setPersonal((current) => ({ ...current, [person.id]: file }))}
            onReject={setError}
          />
          {selected.map((kind) => (
            <Field key={kind} label={`Arquivo de ${PRODUCTS[kind].label}`}>
              <input
                type="file"
                aria-label={`Arquivo de ${PRODUCTS[kind].label} de ${person.name}`}
                className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2"
                onChange={(event) => {
                  const next = event.target.files?.[0] ?? null;
                  if (next && next.size > 40 * 1024 * 1024) {
                    setError("O arquivo passa de 40 MB. Envie um arquivo menor.");
                    event.target.value = "";
                    setFiles((current) => ({ ...current, [person.id]: { ...current[person.id], [kind]: null } }));
                    return;
                  }
                  setError("");
                  setFiles((current) => ({ ...current, [person.id]: { ...current[person.id], [kind]: next } }));
                }}
              />
              <span className="block text-sm text-muted-foreground">
                {files[person.id]?.[kind] ? `Selecionado: ${files[person.id]?.[kind]?.name}` : "Nenhum arquivo deste item."}
              </span>
            </Field>
          ))}
        </section>
      ))}

      <section className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2">
        <Field label="Prazo">
          <Input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className="h-10" />
        </Field>
        <Field label="Pagamento">
          <Choice
            value={payment}
            onValueChange={(value) => setPayment(value as Payment)}
            options={Object.entries(PAYMENTS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        {payment === "cartao" || payment === "boleto" ? (
          <Field label="Parcelas">
            <Choice
              value={installments}
              onValueChange={setInstallments}
              options={Array.from({ length: 12 }, (_, index) => {
                const value = String(index + 1);
                return { value, label: value === "1" ? "1x" : `${value}x` };
              })}
            />
          </Field>
        ) : null}
        <Field label="Desconto" hint="Opcional. Vale para cada contrato. Use 0 ou deixe em branco.">
          <Input inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} className="h-10" placeholder="0,00" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observação da venda">
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {error ? (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            <span className="text-muted-foreground">Total de cada formando </span>
            {priceOpen ? (
              <span className="text-base font-semibold">A definir</span>
            ) : (
              <Money value={Math.max(0, gross - discountValue)} className="text-base font-semibold" />
            )}
          </p>
          <Button type="submit" className="h-11 px-4">
            Vender unidade
          </Button>
        </div>
      </div>
    </form>
  );
}
