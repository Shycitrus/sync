"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PrinterIcon } from "lucide-react";
import { toast } from "sonner";
import { Choice } from "@/components/choice";
import { DownloadZipButton } from "@/components/download-zip";
import { DropboxPick } from "@/components/dropbox-pick";
import { Field, Money, Pending, StagePill } from "@/components/bits";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  PAYMENTS,
  PRODUCTS,
  STAGES,
  STUDIO,
  osNumber,
  paymentPhrase,
} from "@/lib/catalog";
import { formatDay, moneyInput, parseDecimal } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { isSignature } from "@/lib/signature";
import { useStore } from "@/lib/store";
import { itemTotal, saleGross, saleLocked, saleTotal } from "@/lib/totals";
import type { ContractPatch, Payment, Sale, State } from "@/lib/types";
import type { ZipRequest } from "@/lib/zip-request";

type ItemDraft = {
  qty: string;
  price: string;
  details: string;
  dropboxUrl: string;
  tracking: string;
};

type Draft = {
  deadline: string;
  payment: Payment;
  installments: string;
  discount: string;
  notes: string;
  clause: string;
  signatureGraduate: string;
  signatureSeller: string;
  items: Record<string, ItemDraft>;
};

export function ContractPage({ saleId }: { saleId: string }) {
  const store = useStore();
  if (!store.ready || !store.state) return <Pending label="Abrindo o contrato…" />;
  const sale = store.state.sales.find((item) => item.id === saleId) ?? null;
  const viewer = store.state.sellers.find((person) => person.id === store.viewerId) ?? null;
  if (sale && viewer?.role === "vendedor" && sale.sellerId !== viewer.id) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Esse contrato é de outro vendedor</h1>
        <p className="mt-2 text-sm text-muted-foreground">A lista deste login mostra só as vendas de quem entrou.</p>
      </div>
    );
  }
  if (!sale) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Esse contrato não está neste aparelho</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ele pode ter sido desfeito, ou foi criado em outro navegador.
        </p>
        <Link href="/vendas" className="mt-4 inline-block text-sm font-medium text-primary">
          Ver contratos
        </Link>
      </div>
    );
  }
  return <ContractEditor key={sale.id} state={store.state} sale={sale} />;
}

function ContractEditor({ state, sale }: { state: State; sale: Sale }) {
  const router = useRouter();
  const { updateContract, advanceItem, returnItem, cancelSale } = useStore();
  const graduate = findGraduate(state, sale.graduateId);
  const seller = findSeller(state, sale.sellerId);
  const [draft, setDraft] = useState<Draft>(() => ({
    deadline: sale.deadline,
    payment: sale.payment,
    installments: String(sale.installments),
    discount: sale.discount ? moneyInput(sale.discount) : "",
    notes: sale.notes,
    clause: sale.clause,
    signatureGraduate: sale.signatureGraduate,
    signatureSeller: sale.signatureSeller,
    items: Object.fromEntries(
      sale.items.map((item) => [
        item.id,
        {
          qty: String(item.qty),
          price: moneyInput(item.unitPrice),
          details: item.details,
          dropboxUrl: item.dropboxUrl,
          tracking: item.tracking,
        },
      ]),
    ),
  }));
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const locked = saleLocked(sale);
  const cancelled = sale.cancelled === true;

  useEffect(() => {
    document.title = `${sale.number} · Sync`;
  }, [sale.number]);

  if (!graduate || !seller) {
    return <p className="text-sm text-muted-foreground">Faltam o formando ou o vendedor deste contrato.</p>;
  }

  function itemDraft(id: string): ItemDraft {
    return draft.items[id];
  }

  function setItem(id: string, patch: Partial<ItemDraft>) {
    setDraft((current) => ({
      ...current,
      items: { ...current.items, [id]: { ...current.items[id], ...patch } },
    }));
  }

  function buildPatch(): ContractPatch | null {
    const discount = draft.discount.trim() ? parseDecimal(draft.discount) : 0;
    if (discount === null) {
      toast.error("O desconto não está válido.");
      return null;
    }
    const items: ContractPatch["items"] = [];
    for (const item of sale.items) {
      const row = itemDraft(item.id);
      const price = parseDecimal(row.price);
      const qty = Number(row.qty);
      if (price === null || !Number.isInteger(qty)) {
        toast.error(`Confira quantidade e preço de ${PRODUCTS[item.kind].label}.`);
        return null;
      }
      items.push({
        id: item.id,
        qty,
        unitPrice: price,
        details: row.details,
        dropboxUrl: row.dropboxUrl,
        tracking: row.tracking,
      });
    }
    return {
      deadline: draft.deadline,
      payment: draft.payment,
      installments: Number(draft.installments),
      discount,
      notes: draft.notes,
      clause: draft.clause,
      signatureGraduate: draft.signatureGraduate,
      signatureSeller: draft.signatureSeller,
      items,
    };
  }

  function persist(quiet = false): ContractPatch | null {
    const patch = buildPatch();
    if (!patch) return null;
    const result = updateContract(sale.id, patch);
    if (!result.ok) {
      toast.error(result.message);
      return null;
    }
    if (!quiet) toast.success(result.message);
    return patch;
  }

  function payload(patch: ContractPatch): ZipRequest {
    return {
      number: sale.number,
      createdOn: sale.createdOn,
      deadline: patch.deadline,
      payment: patch.payment,
      installments: patch.payment === "pix" || patch.payment === "dinheiro" ? 1 : patch.installments,
      discount: patch.discount,
      notes: patch.notes,
      clause: patch.clause,
      signatureGraduate: patch.signatureGraduate,
      signatureSeller: patch.signatureSeller,
      graduate: {
        name: graduate!.name,
        phone: graduate!.phone,
        email: graduate!.email,
        course: graduate!.course,
        institution: graduate!.institution,
        className: graduate!.className,
        ceremonyOn: graduate!.ceremonyOn,
        address: graduate!.address,
        city: graduate!.city,
        state: graduate!.state,
      },
      seller: { name: seller!.name, phone: seller!.phone },
      items: sale.items.map((item) => {
        const row = patch.items.find((entry) => entry.id === item.id)!;
        return {
          kind: item.kind,
          qty: row.qty,
          unitPrice: row.unitPrice,
          details: row.details,
          dropboxUrl: row.dropboxUrl,
          stage: item.stage,
        };
      }),
    };
  }

  const previewItems = sale.items.map((item) => {
    const row = itemDraft(item.id);
    const price = parseDecimal(row?.price ?? "") ?? item.unitPrice;
    const qty = Number(row?.qty ?? item.qty) || item.qty;
    return { ...item, qty, unitPrice: price };
  });
  const discountPreview = draft.discount.trim() ? parseDecimal(draft.discount) ?? sale.discount : 0;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium tracking-wide text-primary uppercase">Contrato e ordem de serviço</p>
          <h1 className="text-2xl font-semibold tracking-tight">{sale.number}</h1>
          {cancelled ? <p className="mt-1 text-sm text-destructive">Contrato cancelado. Os outros formandos da unidade seguem.</p> : null}
          <p className="mt-2 text-sm">
            <Link href="/sac" className="underline">
              SAC deste contrato
            </Link>
            {(state.tickets ?? []).filter((ticket) => ticket.saleId === sale.id).length > 0
              ? ` · ${(state.tickets ?? [])
                  .filter((ticket) => ticket.saleId === sale.id)
                  .map((ticket) => ticket.number)
                  .join(", ")}`
              : " · nenhum protocolo"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => persist()}>
            Salvar
          </Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>
            <PrinterIcon />
            Imprimir
          </Button>
          <DownloadZipButton
            filename={`${sale.number}.zip`}
            prepare={() => {
              const patch = persist(true);
              return patch ? payload(patch) : null;
            }}
          />
        </div>
      </div>

      <article className="bg-white px-4 py-6 text-foreground shadow-sm ring-1 ring-foreground/10 sm:px-8 print:shadow-none print:ring-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">
              {[STUDIO.legal, STUDIO.document].filter(Boolean).join(" · ")}
            </p>
            <h2 className="mt-1 text-xl font-semibold">Contrato e ordem de serviço</h2>
            <p className="text-sm text-muted-foreground">
              {[`${STUDIO.city}/${STUDIO.state}`, STUDIO.phone].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="text-sm">
            <p className="font-medium">{sale.number}</p>
            <p className="text-muted-foreground">Fechado em {formatDay(sale.createdOn)}</p>
          </div>
        </div>

        <p className="no-print mt-4 text-sm text-muted-foreground">
          Venda, produção, conferência e envio. O ZIP junta este contrato e o arquivo de cada item.
        </p>

        <section className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium">Contratante</h3>
            <p className="mt-1 font-medium">{graduate.name}</p>
            <p className="text-sm">
              {[graduate.course, graduate.institution, graduate.className].filter(Boolean).join(" · ")}
            </p>
            <p className="text-sm text-muted-foreground">
              {graduate.address} · {graduate.city}/{graduate.state}
            </p>
            <p className="text-sm text-muted-foreground">
              {graduate.phone}
              {graduate.email ? ` · ${graduate.email}` : ""}
            </p>
            <p className="text-sm text-muted-foreground">Colação {formatDay(graduate.ceremonyOn)}</p>
          </div>
          <div>
            <h3 className="text-sm font-medium">Vendedor da visita</h3>
            <p className="mt-1">{seller.name}</p>
            <p className="text-sm text-muted-foreground">{seller.phone}</p>
            <div className="mt-3">
              <Field label="Prazo combinado">
                <Input
                  type="date"
                  value={draft.deadline}
                  onChange={(event) => setDraft({ ...draft, deadline: event.target.value })}
                  className="contract-field h-10 bg-white"
                />
              </Field>
            </div>
          </div>
        </section>

        {locked ? (
          <p className="no-print mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Valores e pagamento travados porque o item já está em produção. Prazo, personalização e link ainda mudam enquanto a etapa permite.
          </p>
        ) : null}

        <section className="mt-6 space-y-4">
          <h3 className="text-sm font-medium">Itens</h3>
          <p className="no-print text-sm text-muted-foreground">
            Arquivo pessoal: {graduate?.fileName || "ainda não enviado"}.
            {sale.digital ? " Arquivo digital marcado nesta venda." : " Sem arquivo digital."}
            {" "}
            O link do Dropbox continua opcional e entra no ZIP quando estiver preenchido.
          </p>
          {sale.items.map((item) => {
            const row = itemDraft(item.id);
            const product = PRODUCTS[item.kind];
            const detailsLocked = item.stage === "conferencia" || item.stage === "envio" || item.stage === "entregue";
            const linkLocked = item.stage === "entregue";
            return (
              <div key={item.id} className="rounded-lg border border-border/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">{osNumber(sale.number, item.kind)}</p>
                    <p className="font-medium">{product.label}</p>
                    {item.fileName ? <p className="text-sm text-muted-foreground">Arquivo: {item.fileName}</p> : null}
                  </div>
                  <StagePill stage={item.stage} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Quantidade">
                    <Input
                      value={row.qty}
                      disabled={locked}
                      onChange={(event) => setItem(item.id, { qty: event.target.value })}
                      className="contract-field h-10 bg-white"
                    />
                  </Field>
                  <Field label="Preço">
                    <Input
                      value={row.price}
                      disabled={locked}
                      onChange={(event) => setItem(item.id, { price: event.target.value })}
                      className="contract-field h-10 bg-white"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Personalização">
                      <Input
                        value={row.details}
                        disabled={detailsLocked}
                        onChange={(event) => setItem(item.id, { details: event.target.value })}
                        className="contract-field h-10 bg-white"
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Link do Dropbox">
                      <Input
                        value={row.dropboxUrl}
                        disabled={linkLocked}
                        onChange={(event) => setItem(item.id, { dropboxUrl: event.target.value })}
                        placeholder="https://www.dropbox.com/..."
                        className="contract-field h-10 bg-white"
                      />
                      {linkLocked ? null : <DropboxPick mode="link" onLink={(url) => setItem(item.id, { dropboxUrl: url })} />}
                    </Field>
                  </div>
                  {item.stage === "conferencia" || item.stage === "envio" || item.stage === "entregue" ? (
                    <div className="sm:col-span-2">
                      <Field label="Rastreio">
                        <Input
                          value={row.tracking}
                          onChange={(event) => setItem(item.id, { tracking: event.target.value })}
                          placeholder="BR123456789BR"
                          className="contract-field h-10 bg-white"
                        />
                      </Field>
                    </div>
                  ) : null}
                </div>
                {item.returnNote && item.stage === "producao" ? (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                    Voltou da conferência: {item.returnNote}
                  </p>
                ) : null}
                <p className="mt-3 text-sm">
                  Subtotal <Money value={itemTotal({ qty: Number(row.qty) || 0, unitPrice: parseDecimal(row.price) ?? 0 })} />
                </p>
                <div className="no-print mt-3 flex flex-wrap gap-2">
                  {STAGES[item.stage].advance ? (
                    <Button
                      type="button"
                      onClick={() => {
                        if (!persist(true)) return;
                        const result = advanceItem(sale.id, item.id, row.tracking);
                        if (!result.ok) toast.error(result.message);
                        else toast.success(result.message);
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
                        if (!persist(true)) return;
                        const result = returnItem(sale.id, item.id, reasons[item.id] ?? "");
                        if (!result.ok) toast.error(result.message);
                        else {
                          toast.success(result.message);
                          setReasons((current) => ({ ...current, [item.id]: "" }));
                        }
                      }}
                    >
                      Devolver para produção
                    </Button>
                  ) : null}
                </div>
                {item.stage === "conferencia" ? (
                  <div className="no-print mt-3">
                    <Field label="O que a conferência recusou">
                      <Textarea
                        value={reasons[item.id] ?? ""}
                        onChange={(event) =>
                          setReasons((current) => ({ ...current, [item.id]: event.target.value }))
                        }
                        className="bg-white"
                      />
                    </Field>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2">
          {locked ? (
            <p className="text-sm sm:col-span-2">
              Pagamento: {paymentPhrase(sale.payment, sale.installments)} ({PAYMENTS[sale.payment]})
            </p>
          ) : (
            <>
              <Field label="Pagamento">
                <Choice
                  value={draft.payment}
                  onValueChange={(value) => setDraft({ ...draft, payment: value as Payment })}
                  options={Object.entries(PAYMENTS).map(([value, label]) => ({ value, label }))}
                />
              </Field>
              {draft.payment === "cartao" || draft.payment === "boleto" ? (
                <Field label="Parcelas">
                  <Choice
                    value={draft.installments}
                    onValueChange={(value) => setDraft({ ...draft, installments: value })}
                    options={Array.from({ length: 12 }, (_, index) => ({
                      value: String(index + 1),
                      label: `${index + 1}x`,
                    }))}
                  />
                </Field>
              ) : (
                <p className="self-end text-sm text-muted-foreground">{paymentPhrase(draft.payment, 1)}</p>
              )}
            </>
          )}
          <Field label="Desconto">
            <Input
              value={draft.discount}
              disabled={locked}
              onChange={(event) => setDraft({ ...draft, discount: event.target.value })}
              className="contract-field h-10 bg-white"
              placeholder="0,00"
            />
          </Field>
        </section>

        <div className="mt-4 text-right text-sm">
          <p>
            Itens{" "}
            <Money
              value={saleGross({
                items: previewItems,
                digital: sale.digital,
                digitalPrice: sale.digitalPrice,
              })}
            />
          </p>
          {discountPreview > 0 ? <p>Desconto <Money value={discountPreview} /></p> : null}
          <p className="text-base font-semibold">
            Total{" "}
            <Money
              value={saleTotal({
                items: previewItems,
                discount: discountPreview,
                digital: sale.digital,
                digitalPrice: sale.digitalPrice,
              })}
            />
          </p>
          <p className="text-muted-foreground">
            {paymentPhrase(draft.payment, Number(draft.installments) || 1)}
          </p>
        </div>

        <section className="mt-6 space-y-3">
          <Field label="Observação da visita">
            <Textarea
              value={draft.notes}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              className="contract-field bg-white"
            />
          </Field>
          <Field label="Combinação extra">
            <Textarea
              value={draft.clause}
              onChange={(event) => setDraft({ ...draft, clause: event.target.value })}
              className="contract-field bg-white"
              placeholder="Entrega em outro endereço, horário, quem recebe"
            />
          </Field>
        </section>

        <section className="mt-6">
          <h3 className="text-sm font-medium">Condições</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
            {state.clauses.map((clause) => (
              <li key={clause}>{clause}</li>
            ))}
          </ol>
        </section>

        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <SignBlock
            label="Contratante"
            name={graduate.name}
            value={draft.signatureGraduate}
            onChange={(value) => setDraft({ ...draft, signatureGraduate: value })}
          />
          <SignBlock
            label="Vendedor"
            name={seller.name}
            value={draft.signatureSeller}
            onChange={(value) => setDraft({ ...draft, signatureSeller: value })}
          />
        </section>

        <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
          Minuta da operação da {STUDIO.trade}. Revise o texto com o jurídico de vocês antes de usar com cliente.
        </p>
      </article>

      {!cancelled ? (
        <div className="no-print mt-4">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              const result = cancelSale(sale.id);
              if (!result.ok) toast.error(result.message);
              else {
                toast.success(result.message);
                router.push("/vendas");
              }
            }}
          >
            Cancelar formando
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SignBlock({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      {isSignature(value) ? (
        <>
          {/* The data URL is checked against a png base64 pattern before it reaches the image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={`Assinatura de ${name}`} className="mt-2 h-20 max-w-full object-contain object-left" />
          <Button type="button" variant="ghost" size="sm" className="no-print px-0" onClick={() => onChange("")}>
            Assinar de novo
          </Button>
        </>
      ) : (
        <div className="no-print">
          <SignaturePad label={`Assinatura de ${name}`} onChange={onChange} />
        </div>
      )}
      {!isSignature(value) ? <span className="mt-8 hidden border-b border-foreground print:block" /> : null}
      <p className="mt-1 text-sm font-medium">{name}</p>
    </div>
  );
}
