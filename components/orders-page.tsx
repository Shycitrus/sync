"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Money, PageHeader, PageSkeleton, StatusPill } from "@/components/bits";
import { Choice } from "@/components/choice";
import { NewOrderDialog } from "@/components/new-order-dialog";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CHANNEL_ORDER,
  CHANNELS,
  QUEUE,
  STATUS_FLOW,
  STATUSES,
  paymentLabel,
} from "@/lib/catalog";
import { todayStamp } from "@/lib/dates";
import { duePhrase, formatDay } from "@/lib/format";
import { merchandise, orderCost, orderFee, orderMargin, orderTotal } from "@/lib/money";
import { useStore } from "@/lib/store";
import type { Channel, Order, OrderStatus } from "@/lib/types";

type Filter = "todos" | "fila" | OrderStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "fila", label: "Na fila" },
  { id: "aberto", label: "Em aberto" },
  { id: "aprovado", label: "Aprovados" },
  { id: "separacao", label: "Em separação" },
  { id: "enviado", label: "Enviados" },
  { id: "entregue", label: "Entregues" },
  { id: "cancelado", label: "Cancelados" },
];

export function OrdersPage() {
  const store = useStore();
  const { ready, state, focus, setFocus, preset, setPreset } = store;
  const [filter, setFilter] = useState<Filter>("todos");
  const [channel, setChannel] = useState<Channel | "todos">("todos");
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const openId = focus?.type === "order" ? focus.id : pickedId;
  const activeFilter: Filter = preset?.page === "orders" ? preset.filter : filter;

  function chooseFilter(value: Filter) {
    if (preset?.page === "orders") setPreset(null);
    setFilter(value);
  }

  function openOrder(id: string) {
    if (focus) setFocus(null);
    setPickedId(id);
  }

  function closeOrder() {
    setPickedId(null);
    if (focus?.type === "order") setFocus(null);
  }

  const rows = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return state.orders
      .filter((order) => {
        if (activeFilter === "fila") return QUEUE.includes(order.status);
        if (activeFilter !== "todos" && order.status !== activeFilter) return false;
        if (channel !== "todos" && order.channel !== channel) return false;
        if (!term) return true;
        const customer = state.customers.find((item) => item.id === order.customerId);
        return `${order.number} ${customer?.name ?? ""} ${CHANNELS[order.channel].label}`
          .toLocaleLowerCase("pt-BR")
          .includes(term);
      })
      .sort((a, b) => (a.createdOn < b.createdOn ? 1 : a.createdOn > b.createdOn ? -1 : b.number.localeCompare(a.number)));
  }, [activeFilter, channel, query, state]);

  if (!ready || !state) return <PageSkeleton />;
  const selected = state.orders.find((order) => order.id === openId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Vendas"
        title="Pedidos de venda"
        description="O que entrou pelos canais e o que ainda precisa de separação, nota ou envio."
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon />
            Novo pedido
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Número ou cliente"
          aria-label="Filtrar pedidos"
          className="bg-card sm:max-w-xs"
        />
        <Choice
          value={activeFilter}
          onValueChange={(value) => chooseFilter(value as Filter)}
          className="sm:w-44"
          options={FILTERS.map((item) => ({ value: item.id, label: item.label }))}
        />
        <Choice
          value={channel}
          onValueChange={(value) => setChannel(value as Channel | "todos")}
          className="sm:w-48"
          options={[
            { value: "todos", label: "Todos os canais" },
            ...CHANNEL_ORDER.map((id) => ({ value: id, label: CHANNELS[id].label })),
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
          <p className="font-medium">Nenhum pedido com esses filtros.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Limpe a busca ou lance uma venda nova.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Nota</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((order) => {
                const customer = state.customers.find((item) => item.id === order.customerId);
                return (
                  <TableRow
                    key={order.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => openOrder(order.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") openOrder(order.id);
                    }}
                  >
                    <TableCell className="font-medium">{order.number}</TableCell>
                    <TableCell>{formatDay(order.createdOn)}</TableCell>
                    <TableCell>{customer?.name}</TableCell>
                    <TableCell>{CHANNELS[order.channel].short}</TableCell>
                    <TableCell>
                      <StatusPill status={order.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {invoiceLabel(order)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={orderTotal(order)} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <OrderSheet
        key={selected?.id ?? "fechado"}
        order={selected}
        onOpenChange={(open) => {
          if (!open) closeOrder();
        }}
        onCancel={() => selected && setCancelId(selected.id)}
      />
      {creating ? (
        <NewOrderDialog
          open
          onOpenChange={setCreating}
          onCreated={(id) => openOrder(id)}
        />
      ) : null}
      <Dialog open={Boolean(cancelId)} onOpenChange={(open) => !open && setCancelId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar este pedido?</DialogTitle>
            <DialogDescription>
              O estoque dos itens volta. Se a conta ainda estiver em aberto, ela é cancelada.
              Se o recebimento já foi baixado, lançamos um estorno no contas a pagar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelId(null)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!cancelId) return;
                const result = store.cancelOrder(cancelId);
                setCancelId(null);
                if (!result.ok) {
                  toast.error(result.message);
                  return;
                }
                toast.success(
                  result.refund
                    ? `${result.number} cancelado. O estoque voltou e o estorno entrou no contas a pagar.`
                    : `${result.number} cancelado. O estoque voltou.`,
                );
              }}
            >
              Cancelar pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function invoiceLabel(order: Order): string {
  if (order.invoice.status === "autorizada" && order.invoice.number) {
    return `NF ${order.invoice.number}`;
  }
  if (order.invoice.status === "cancelada") return "NF cancelada";
  return "NF pendente";
}

function OrderSheet({
  order,
  onOpenChange,
  onCancel,
}: {
  order: Order | null;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
}) {
  const { state, advanceOrder, emitInvoice, settleReceivable } = useStore();
  const [tracking, setTracking] = useState(order?.tracking ?? "");

  const customer = state?.customers.find((item) => item.id === order?.customerId);
  const receivable = state?.receivables.find(
    (item) => item.orderId === order?.id && item.status !== "cancelado",
  );
  const today = todayStamp();
  const meta = order ? STATUSES[order.status] : null;
  const step = order ? STATUS_FLOW.indexOf(order.status) : -1;

  return (
    <Sheet open={Boolean(order)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {order && meta && customer ? (
          <>
            <SheetHeader className="pr-8">
              <SheetTitle>{order.number}</SheetTitle>
              <SheetDescription>
                {formatDay(order.createdOn)} · {CHANNELS[order.channel].label} ·{" "}
                {paymentLabel(order.payment)}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={order.status} />
                <span className="text-sm text-muted-foreground">
                  {customer.name} · {customer.city}/{customer.state}
                </span>
              </div>

              {order.status !== "cancelado" ? (
                <ol className="grid grid-cols-5 gap-1 text-center text-[10px]">
                  {STATUS_FLOW.map((status, index) => (
                    <li
                      key={status}
                      className={
                        index <= step ? "font-medium text-primary" : "text-muted-foreground"
                      }
                    >
                      <span
                        className={`mx-auto mb-1 block h-1 rounded-full ${index <= step ? "bg-primary" : "bg-muted"}`}
                      />
                      {STATUSES[status].label}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">Pedido cancelado.</p>
              )}

              <div className="overflow-hidden rounded-lg ring-1 ring-foreground/10">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Qtd</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {order.items.map((item) => (
                      <TableRow key={`${item.productId}-${item.sku}`}>
                        <TableCell>
                          <span className="block">{item.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.sku}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.qty}</TableCell>
                        <TableCell className="text-right">
                          <Money value={item.price * item.qty} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <dl className="space-y-1 text-sm">
                <Line label="Produtos" value={merchandise(order)} />
                <Line label="Frete" value={order.shipping} />
                <Line label="Total do pedido" value={orderTotal(order)} strong />
                <Line
                  label={`Taxa ${CHANNELS[order.channel].label}`}
                  value={-orderFee(order)}
                />
                <Line label="Custo dos produtos" value={-orderCost(order)} />
                <Line label="Margem estimada" value={orderMargin(order)} strong />
              </dl>

              {order.status === "separacao" ? (
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">Rastreio</span>
                  <Input
                    value={tracking}
                    onChange={(event) => setTracking(event.target.value)}
                    placeholder="Opcional, se a transportadora já gerou o código"
                  />
                </label>
              ) : order.tracking ? (
                <p className="text-sm">
                  Rastreio <span className="font-mono">{order.tracking}</span>
                </p>
              ) : null}

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-muted/60 p-3 text-sm">
                  <p className="font-medium">
                    {order.invoice.status === "autorizada"
                      ? `NF-e ${order.invoice.number} · série 1`
                      : order.invoice.status === "cancelada"
                        ? "NF-e cancelada"
                        : "NF-e pendente"}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Simulação. Nenhum arquivo é transmitido à SEFAZ.
                    {order.invoice.issuedOn
                      ? ` Emitida em ${formatDay(order.invoice.issuedOn)}.`
                      : ""}
                  </p>
                </div>
                <div className="rounded-lg bg-muted/60 p-3 text-sm">
                  {receivable ? (
                    <>
                      <p className="font-medium">Conta a receber</p>
                      <p className="mt-1">
                        <Money value={receivable.amount} /> ·{" "}
                        {receivable.status === "recebido"
                          ? `recebido em ${formatDay(receivable.settledOn ?? receivable.dueOn)}`
                          : duePhrase(receivable.dueOn, today, true)}
                      </p>
                    </>
                  ) : (
                    <p className="text-muted-foreground">Sem conta a receber ativa.</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {meta.action ? (
                  <Button
                    onClick={() => {
                      const result = advanceOrder(order.id, tracking);
                      if (!result.ok) toast.error(result.message);
                      else toast.success(`${result.number} agora está ${result.statusLabel.toLocaleLowerCase("pt-BR")}.`);
                    }}
                  >
                    {meta.action}
                  </Button>
                ) : null}
                {order.invoice.status === "pendente" && order.status !== "cancelado" ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      const result = emitInvoice(order.id);
                      if (!result.ok) toast.error(result.message);
                      else
                        toast.success(
                          `NF-e ${result.invoiceNumber} autorizada para ${result.orderNumber}. Simulação, sem envio à SEFAZ.`,
                        );
                    }}
                  >
                    Emitir NF-e
                  </Button>
                ) : null}
                {receivable?.status === "aberto" ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      const result = settleReceivable(receivable.id);
                      if (!result.ok) toast.error(result.message);
                      else toast.success(`${result.description} baixado no contas a receber.`);
                    }}
                  >
                    Dar baixa
                  </Button>
                ) : null}
                {order.status !== "cancelado" ? (
                  <Button variant="ghost" onClick={onCancel}>
                    Cancelar pedido
                  </Button>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Line({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={strong ? "font-medium" : "text-muted-foreground"}>{label}</dt>
      <dd className={strong ? "font-semibold" : ""}>
        <Money value={value} />
      </dd>
    </div>
  );
}
