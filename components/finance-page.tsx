"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Money, PageHeader, PageSkeleton } from "@/components/bits";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { todayStamp } from "@/lib/dates";
import { duePhrase, formatDay, parseDecimal } from "@/lib/format";
import { paymentLabel } from "@/lib/catalog";
import { useStore } from "@/lib/store";

type Lens = "todos" | "abertos" | "vencidos" | "baixados";

export function FinancePage() {
  const store = useStore();
  const { ready, state, preset, setPreset } = store;
  const [tab, setTab] = useState("receber");
  const [lens, setLens] = useState<Lens>("todos");
  const [creating, setCreating] = useState(false);
  const activeLens: Lens = preset?.page === "finance" ? "vencidos" : lens;

  function chooseLens(value: Lens) {
    if (preset?.page === "finance") setPreset(null);
    setLens(value);
  }

  if (!ready || !state) return <PageSkeleton />;
  const today = todayStamp();

  const openIn = state.receivables
    .filter((item) => item.status === "aberto")
    .reduce((sum, item) => sum + item.amount, 0);
  const lateIn = state.receivables
    .filter((item) => item.status === "aberto" && item.dueOn < today)
    .reduce((sum, item) => sum + item.amount, 0);
  const openOut = state.payables
    .filter((item) => item.status === "aberto")
    .reduce((sum, item) => sum + item.amount, 0);
  const lateOut = state.payables
    .filter((item) => item.status === "aberto" && item.dueOn < today)
    .reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Caixa"
        title="Financeiro"
        description="Contas a receber nascem dos pedidos. Contas a pagar são aluguel, fornecedor, anúncio e frete."
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon />
            Nova conta a pagar
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Summary label="A receber" value={openIn} />
        <Summary label="Recebimento vencido" value={lateIn} warn={lateIn > 0} />
        <Summary label="A pagar" value={openOut} />
        <Summary label="Pagamento vencido" value={lateOut} warn={lateOut > 0} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["todos", "Tudo"],
            ["abertos", "Em aberto"],
            ["vencidos", "Vencidos"],
            ["baixados", "Baixados"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={activeLens === id ? "default" : "outline"}
            onClick={() => chooseLens(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList>
          <TabsTrigger value="receber">A receber</TabsTrigger>
          <TabsTrigger value="pagar">A pagar</TabsTrigger>
        </TabsList>
        <TabsContent value="receber" className="pt-3">
          <TitleTable
            rows={state.receivables
              .filter((item) => matchLens(activeLens, item.status === "aberto", item.status === "recebido", item.dueOn, today))
              .map((item) => ({
                id: item.id,
                title: item.description,
                meta: paymentLabel(item.payment),
                amount: item.amount,
                dueOn: item.dueOn,
                open: item.status === "aberto",
                done: item.status === "recebido",
                canceled: item.status === "cancelado",
                settledOn: item.settledOn,
              }))}
            today={today}
            empty="Nenhuma conta a receber neste filtro."
            onSettle={(id) => {
              const result = store.settleReceivable(id);
              if (!result.ok) toast.error(result.message);
              else toast.success(`${result.description} recebido.`);
            }}
          />
        </TabsContent>
        <TabsContent value="pagar" className="pt-3">
          <TitleTable
            rows={state.payables
              .filter((item) => matchLens(activeLens, item.status === "aberto", item.status === "pago", item.dueOn, today))
              .map((item) => ({
                id: item.id,
                title: item.description,
                meta: `${item.supplier} · ${item.category}`,
                amount: item.amount,
                dueOn: item.dueOn,
                open: item.status === "aberto",
                done: item.status === "pago",
                canceled: false,
                settledOn: item.settledOn,
              }))}
            today={today}
            empty="Nenhuma conta a pagar neste filtro."
            onSettle={(id) => {
              const result = store.settlePayable(id);
              if (!result.ok) toast.error(result.message);
              else toast.success(`${result.description} pago.`);
            }}
          />
        </TabsContent>
      </Tabs>

      {creating ? <PayableDialog open onOpenChange={setCreating} /> : null}
    </div>
  );
}

function matchLens(
  lens: Lens,
  open: boolean,
  done: boolean,
  dueOn: string,
  today: string,
): boolean {
  if (lens === "todos") return true;
  if (lens === "abertos") return open;
  if (lens === "baixados") return done;
  return open && dueOn <= today;
}

function Summary({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <div className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${warn ? "text-rose-800" : ""}`}>
        <Money value={value} />
      </p>
    </div>
  );
}

function TitleTable({
  rows,
  today,
  empty,
  onSettle,
}: {
  rows: Array<{
    id: string;
    title: string;
    meta: string;
    amount: number;
    dueOn: string;
    open: boolean;
    done: boolean;
    canceled: boolean;
    settledOn: string | null;
  }>;
  today: string;
  empty: string;
  onSettle: (id: string) => void;
}) {
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1)),
    [rows],
  );
  if (sorted.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-card px-6 py-10 text-center text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Lançamento</TableHead>
            <TableHead>Vencimento</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((row) => {
            const late = row.open && row.dueOn < today;
            return (
              <TableRow key={row.id}>
                <TableCell>
                  <span className="block font-medium">{row.title}</span>
                  <span className="text-xs text-muted-foreground">{row.meta}</span>
                </TableCell>
                <TableCell className={late ? "text-rose-800" : ""}>
                  {duePhrase(row.dueOn, today, row.open)}
                </TableCell>
                <TableCell>
                  {row.canceled
                    ? "Cancelado"
                    : row.done
                      ? `Baixado ${row.settledOn ? formatDay(row.settledOn) : ""}`
                      : late
                        ? "Vencido"
                        : "Em aberto"}
                </TableCell>
                <TableCell className="text-right">
                  <Money value={row.amount} />
                </TableCell>
                <TableCell className="text-right">
                  {row.open ? (
                    <Button size="sm" variant="outline" onClick={() => onSettle(row.id)}>
                      Dar baixa
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function PayableDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { createPayable } = useStore();
  const [description, setDescription] = useState("");
  const [supplier, setSupplier] = useState("");
  const [category, setCategory] = useState("Fornecedores");
  const [amount, setAmount] = useState("");
  const [dueOn, setDueOn] = useState(() => todayStamp());
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova conta a pagar</DialogTitle>
          <DialogDescription>Um lançamento manual, como aluguel ou fornecedor.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Descrição" aria-label="Descrição" value={description} onChange={(event) => setDescription(event.target.value)} />
          <Input placeholder="Favorecido" aria-label="Favorecido" value={supplier} onChange={(event) => setSupplier(event.target.value)} />
          <Input placeholder="Categoria" aria-label="Categoria" value={category} onChange={(event) => setCategory(event.target.value)} />
          <Input placeholder="Valor" aria-label="Valor" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <Input type="date" aria-label="Vencimento" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              const value = parseDecimal(amount);
              if (value === null) {
                setError("Informe o valor.");
                return;
              }
              const result = createPayable({
                description,
                supplier,
                category,
                amount: value,
                dueOn,
              });
              if (!result.ok) {
                setError(result.message);
                return;
              }
              toast.success(`${result.description} entrou no contas a pagar.`);
              onOpenChange(false);
            }}
          >
            Lançar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
