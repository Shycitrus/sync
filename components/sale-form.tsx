"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AwardIcon, BookOpenIcon, FrameIcon, NewspaperIcon, PackageIcon } from "lucide-react";
import { toast } from "sonner";
import { Choice } from "@/components/choice";
import { Field, Money, PageHeader, Pending } from "@/components/bits";
import { GraduateFields, emptyGraduate } from "@/components/graduate-fields";
import { StudentFileField } from "@/components/student-file";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENTS, PRODUCT_ORDER, PRODUCTS } from "@/lib/catalog";
import { addDays, todayStamp } from "@/lib/dates";
import { saveStudentFile } from "@/lib/files";
import { moneyInput, parseDecimal } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { GraduateDraft, ItemKind, Payment, PlaceSaleInput, State } from "@/lib/types";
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
};

function blankItems(): Record<ItemKind, ItemDraft> {
  return Object.fromEntries(
    PRODUCT_ORDER.map((kind) => [
      kind,
      {
        on: false,
        qty: "1",
        price: moneyInput(PRODUCTS[kind].price),
        details: "",
      },
    ]),
  ) as Record<ItemKind, ItemDraft>;
}

export function SaleForm() {
  const params = useSearchParams();
  const preset = params.get("formando") ?? "";
  const { ready, state, placeSale } = useStore();
  if (!ready || !state) return <Pending label="Abrindo a visita…" />;
  return <SaleEditor key={preset || "nova"} state={state} preset={preset} placeSale={placeSale} />;
}

function SaleEditor({
  state,
  preset,
  placeSale,
}: {
  state: State;
  preset: string;
  placeSale: (input: PlaceSaleInput) => {
    ok: boolean;
    message: string;
    data?: { saleId: string; graduateId: string };
  };
}) {
  const router = useRouter();
  const linked = state.graduates.some((graduate) => graduate.id === preset);
  const sellers = state.sellers.filter((seller) => seller.role === "vendedor");
  const [sellerMode, setSellerMode] = useState<"lista" | "novo">("lista");
  const [sellerId, setSellerId] = useState(sellers[0]?.id ?? "");
  const [sellerName, setSellerName] = useState("");
  const [sellerPhone, setSellerPhone] = useState("");
  const [graduateMode, setGraduateMode] = useState<"lista" | "novo">(linked ? "lista" : "novo");
  const [graduateId, setGraduateId] = useState(linked ? preset : state.graduates[0]?.id ?? "");
  const [graduate, setGraduate] = useState<GraduateDraft>(emptyGraduate());
  const [items, setItems] = useState(blankItems);
  const [deadline, setDeadline] = useState(addDays(todayStamp(), 21));
  const [payment, setPayment] = useState<Payment>("pix");
  const [installments, setInstallments] = useState("1");
  const [discount, setDiscount] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [digital, setDigital] = useState(false);
  const [error, setError] = useState("");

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
  const discountValue = discount.trim() ? parseDecimal(discount) ?? 0 : 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const listed = state.graduates.find((person) => person.id === graduateId);
    const needsFile = graduateMode === "novo" || !listed?.fileName;
    if (needsFile && !file) {
      setError("Envie um arquivo para concluir o cadastro. Um arquivo basta.");
      return;
    }
    const payloadItems = [];
    for (const kind of PRODUCT_ORDER) {
      const draft = items[kind];
      if (!draft.on) continue;
      const qty = Number(draft.qty);
      const unitPrice = parseDecimal(draft.price);
      if (unitPrice === null) {
        setError(`O preço de ${PRODUCTS[kind].label} não está válido.`);
        return;
      }
      payloadItems.push({
        kind,
        qty,
        unitPrice,
        details: draft.details,
        dropboxUrl: "",
      });
    }
    const discountNumber = discount.trim() ? parseDecimal(discount) : 0;
    if (discountNumber === null) {
      setError("O desconto não está válido.");
      return;
    }
    const result = placeSale({
      sellerId,
      newSeller: sellerMode === "novo" ? { name: sellerName, phone: sellerPhone } : null,
      graduateId,
      newGraduate: graduateMode === "novo" ? graduate : null,
      deadline,
      payment,
      installments: Number(installments),
      discount: discountNumber,
      notes,
      fileName: file?.name ?? "",
      digital,
      items: payloadItems,
    });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (file && result.data?.graduateId) {
      try {
        await saveStudentFile(result.data.graduateId, file);
      } catch {
        toast.error("A venda entrou, mas o arquivo não ficou salvo neste navegador. Envie de novo na ficha do formando.");
      }
    }
    toast.success(result.message);
    router.push(`/vendas/${result.data?.saleId ?? ""}`);
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <PageHeader
        eyebrow="Na casa do formando"
        title="Nova venda"
        description="Escolha quem está na visita, o formando e os itens. Um arquivo no cadastro basta para seguir, e os itens entram direto na produção."
      />

      <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={sellerMode === "lista" ? "default" : "outline"} onClick={() => setSellerMode("lista")}>
            Vendedor da equipe
          </Button>
          <Button type="button" variant={sellerMode === "novo" ? "default" : "outline"} onClick={() => setSellerMode("novo")}>
            Outro vendedor
          </Button>
        </div>
        {sellerMode === "lista" ? (
          <Field label="Quem está na visita">
            <Choice
              value={sellerId}
              onValueChange={setSellerId}
              options={sellers.map((seller) => ({ value: seller.id, label: seller.name }))}
            />
          </Field>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do vendedor">
              <Input value={sellerName} onChange={(event) => setSellerName(event.target.value)} className="h-10" />
            </Field>
            <Field label="Telefone">
              <Input value={sellerPhone} onChange={(event) => setSellerPhone(event.target.value)} className="h-10" inputMode="tel" />
            </Field>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={graduateMode === "novo" ? "default" : "outline"} onClick={() => setGraduateMode("novo")}>
            Cadastrar nesta visita
          </Button>
          <Button type="button" variant={graduateMode === "lista" ? "default" : "outline"} onClick={() => setGraduateMode("lista")}>
            Formando já cadastrado
          </Button>
        </div>
        {graduateMode === "lista" ? (
          <Field label="Formando">
            <Choice
              value={graduateId}
              onValueChange={setGraduateId}
              options={state.graduates.map((person) => ({
                value: person.id,
                label: `${person.name} · ${person.course}`,
              }))}
            />
          </Field>
        ) : (
          <GraduateFields value={graduate} onChange={setGraduate} />
        )}
        <StudentFileField
          existingName={
            graduateMode === "lista"
              ? state.graduates.find((person) => person.id === graduateId)?.fileName
              : undefined
          }
          file={file}
          onFile={setFile}
          onReject={setError}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">Itens da formatura</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            O preço de tabela pode mudar na hora. O arquivo do cadastro segue com todos os itens para a produção.
          </p>
        </div>
        <div className="grid gap-3">
          {PRODUCT_ORDER.map((kind) => {
            const product = PRODUCTS[kind];
            const draft = items[kind];
            const Icon = ICONS[kind];
            return (
              <article
                key={kind}
                className={cn(
                  "rounded-xl bg-card p-4 ring-1",
                  draft.on ? "ring-primary/50" : "ring-foreground/10",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon className="size-4" />
                    </span>
                    <span>
                      <span className="block font-medium">{product.label}</span>
                      <span className="block text-sm text-muted-foreground">
                        {product.blurb} · tabela <Money value={product.price} />
                      </span>
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={draft.on ? "secondary" : "outline"}
                    onClick={() => updateItem(kind, { on: !draft.on })}
                  >
                    {draft.on ? "Tirar" : "Incluir"}
                  </Button>
                </div>
                {draft.on ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Quantidade">
                      <Input
                        inputMode="numeric"
                        value={draft.qty}
                        onChange={(event) => updateItem(kind, { qty: event.target.value })}
                        className="h-10"
                      />
                    </Field>
                    <Field label="Preço">
                      <Input
                        inputMode="decimal"
                        value={draft.price}
                        onChange={(event) => updateItem(kind, { price: event.target.value })}
                        className="h-10"
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Personalização" hint="Capa, páginas, nome no diploma, tamanho da tela">
                        <Input
                          value={draft.details}
                          onChange={(event) => updateItem(kind, { details: event.target.value })}
                          className="h-10"
                        />
                      </Field>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
        <label className="flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <Checkbox
            className="mt-0.5"
            checked={digital}
            onCheckedChange={(value) => setDigital(value === true)}
          />
          <span>
            <span className="block font-medium">Arquivo digital</span>
            <span className="block text-sm text-muted-foreground">
              Só uma marcação. Não pede outro arquivo e não entra na fila como item.
            </span>
          </span>
        </label>
      </section>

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
        <Field label="Desconto" hint="Opcional. Use 0 ou deixe em branco.">
          <Input inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} className="h-10" placeholder="0,00" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observação da visita">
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
            <span className="text-muted-foreground">Total da visita </span>
            <Money value={Math.max(0, gross - discountValue)} className="text-base font-semibold" />
          </p>
          <Button type="submit" className="h-11 px-4">
            Gerar contrato
          </Button>
        </div>
      </div>
    </form>
  );
}
