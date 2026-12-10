"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { CHANNEL_ORDER, CHANNELS, PAYMENTS } from "@/lib/catalog";
import { formatMoney, parseDecimal, roundMoney } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Channel, Payment } from "@/lib/types";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Line = { key: string; productId: string; qty: string };

export function NewOrderDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (id: string) => void;
}) {
  const { state, placeOrder } = useStore();
  const [customerId, setCustomerId] = useState(state?.customers[0]?.id ?? "");
  const [channel, setChannel] = useState<Channel>("mercado_livre");
  const [payment, setPayment] = useState<Payment>("pix");
  const [shipping, setShipping] = useState("0");
  const [lines, setLines] = useState<Line[]>([
    {
      key: "linha-1",
      productId: state?.products.find((product) => product.stock > 0)?.id ?? "",
      qty: "1",
    },
  ]);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  const preview = useMemo(() => {
    if (!state) return { goods: 0, freight: 0, total: 0 };
    const goods = lines.reduce((sum, line) => {
      const product = state.products.find((item) => item.id === line.productId);
      const qty = Number(line.qty);
      if (!product || !Number.isInteger(qty) || qty < 1) return sum;
      return sum + product.price * qty;
    }, 0);
    const freight = shipping.trim() === "" ? 0 : (parseDecimal(shipping) ?? 0);
    return {
      goods: roundMoney(goods),
      freight: roundMoney(freight),
      total: roundMoney(goods + (Number.isFinite(freight) ? freight : 0)),
    };
  }, [lines, shipping, state]);

  function submit() {
    if (!state || lock.current) return;
    const freight = shipping.trim() === "" ? 0 : parseDecimal(shipping);
    if (freight === null || freight < 0) {
      setError("Informe o frete com um número. Use vírgula nos centavos.");
      return;
    }
    const parsed = lines.map((line) => ({
      productId: line.productId,
      qty: Number(line.qty),
    }));
    lock.current = true;
    const result = placeOrder({
      customerId,
      channel,
      payment,
      shipping: freight,
      lines: parsed,
    });
    if (!result.ok) {
      lock.current = false;
      setError(result.message);
      return;
    }
    toast.success(`${result.number} entrou na operação.`);
    onOpenChange(false);
    onCreated?.(result.id);
  }

  if (!state) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Novo pedido de venda</DialogTitle>
          <DialogDescription>
            Pix, cartão e Mercado Pago já entram aprovados. Boleto fica em aberto até o
            pagamento. O estoque baixa na hora.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cliente">
            <Choice
              value={customerId}
              onValueChange={setCustomerId}
              options={state.customers.map((customer) => ({
                value: customer.id,
                label: customer.name,
              }))}
            />
          </Field>
          <Field label="Canal">
            <Choice
              value={channel}
              onValueChange={(value) => setChannel(value as Channel)}
              options={CHANNEL_ORDER.map((id) => ({
                value: id,
                label: CHANNELS[id].label,
              }))}
            />
          </Field>
          <Field label="Pagamento">
            <Choice
              value={payment}
              onValueChange={(value) => setPayment(value as Payment)}
              options={PAYMENTS.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
            />
          </Field>
          <Field label="Frete (R$)">
            <Input
              inputMode="decimal"
              value={shipping}
              onChange={(event) => setShipping(event.target.value)}
              placeholder="0,00"
            />
          </Field>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Itens</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((current) => [
                  ...current,
                  {
                    key: `linha-${current.length + 1}-${Date.now()}`,
                    productId: state.products.find((product) => product.stock > 0)?.id ?? "",
                    qty: "1",
                  },
                ])
              }
            >
              <PlusIcon />
              Item
            </Button>
          </div>
          {lines.map((line) => {
            const product = state.products.find((item) => item.id === line.productId);
            return (
              <div key={line.key} className="grid grid-cols-[1fr_5rem_auto] gap-2">
                <div>
                  <Choice
                    value={line.productId}
                    onValueChange={(value) =>
                      setLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, productId: value } : item,
                        ),
                      )
                    }
                    placeholder="Produto"
                    options={state.products.map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {product
                      ? `${product.stock} em estoque · ${formatMoney(product.price)}`
                      : "Escolha um produto"}
                  </p>
                </div>
                <Input
                  inputMode="numeric"
                  aria-label="Quantidade"
                  value={line.qty}
                  onChange={(event) =>
                    setLines((current) =>
                      current.map((item) =>
                        item.key === line.key
                          ? { ...item, qty: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remover item"
                  disabled={lines.length === 1}
                  onClick={() =>
                    setLines((current) => current.filter((item) => item.key !== line.key))
                  }
                >
                  <Trash2Icon />
                </Button>
              </div>
            );
          })}
        </div>

        <div className="flex items-end justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            Produtos {formatMoney(preview.goods)} · frete {formatMoney(preview.freight)}
          </p>
          <p className="text-base font-semibold tabular-nums">
            {formatMoney(preview.total)}
          </p>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={submit}>
            Lançar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
