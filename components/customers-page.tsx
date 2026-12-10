"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Money, PageHeader, PageSkeleton, StatusPill } from "@/components/bits";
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
import { formatDay } from "@/lib/format";
import { orderTotal } from "@/lib/money";
import { useStore } from "@/lib/store";
import type { Customer } from "@/lib/types";

export function CustomersPage() {
  const { ready, state, focus, setFocus, createCustomer } = useStore();
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const openId = focus?.type === "customer" ? focus.id : pickedId;

  function openCustomer(id: string) {
    if (focus) setFocus(null);
    setPickedId(id);
  }

  function closeCustomer() {
    setPickedId(null);
    if (focus?.type === "customer") setFocus(null);
  }

  const rows = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return state.customers
      .filter((customer) => {
        if (!term) return true;
        return `${customer.name} ${customer.city} ${customer.document}`
          .toLocaleLowerCase("pt-BR")
          .includes(term);
      })
      .map((customer) => {
        const orders = state.orders.filter(
          (order) => order.customerId === customer.id && order.status !== "cancelado",
        );
        const total = orders.reduce((sum, order) => sum + orderTotal(order), 0);
        return { customer, orders: orders.length, total };
      })
      .sort((a, b) => b.total - a.total);
  }, [query, state]);

  if (!ready || !state) return <PageSkeleton />;
  const selected = state.customers.find((customer) => customer.id === openId) ?? null;
  const history = selected
    ? state.orders.filter((order) => order.customerId === selected.id)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Cadastros"
        title="Clientes"
        description="Quem compra da Casa Lumina. Documentos e e-mails são fictícios."
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon />
            Novo cliente
          </Button>
        }
      />
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Nome, cidade ou documento"
        aria-label="Filtrar clientes"
        className="bg-card sm:max-w-sm"
      />
      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum cliente encontrado."
          body="A busca olha nome, cidade e documento."
        />
      ) : (
        <div className="rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead className="text-right">Pedidos</TableHead>
                <TableHead className="text-right">Comprado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ customer, orders, total }) => (
                <TableRow
                  key={customer.id}
                  className="cursor-pointer"
                  tabIndex={0}
                  onClick={() => openCustomer(customer.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") openCustomer(customer.id);
                  }}
                >
                  <TableCell>
                    <span className="block font-medium">{customer.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {customer.kind === "pj" ? "PJ" : "PF"} · {customer.document}
                    </span>
                  </TableCell>
                  <TableCell>
                    {customer.city}/{customer.state}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{customer.email}</TableCell>
                  <TableCell className="text-right tabular-nums">{orders}</TableCell>
                  <TableCell className="text-right">
                    <Money value={total} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && closeCustomer()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {selected ? (
            <>
              <SheetHeader className="pr-8">
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription>
                  {selected.city}/{selected.state} · {selected.document}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6 text-sm">
                <p>{selected.email || "Sem e-mail"}</p>
                <p>{selected.phone || "Sem telefone"}</p>
                <div>
                  <p className="mb-2 font-medium">Pedidos</p>
                  {history.length === 0 ? (
                    <p className="text-muted-foreground">Ainda não comprou.</p>
                  ) : (
                    <ul className="space-y-2">
                      {history.map((order) => (
                        <li key={order.id} className="flex items-center justify-between gap-2">
                          <span>
                            {order.number}
                            <span className="block text-xs text-muted-foreground">
                              {formatDay(order.createdOn)}
                            </span>
                          </span>
                          <span className="flex items-center gap-2">
                            <Money value={orderTotal(order)} />
                            <StatusPill status={order.status} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {creating ? (
        <CustomerDialog
        open
        onOpenChange={setCreating}
        onCreate={(input) => {
          const result = createCustomer(input);
          if (!result.ok) return result.message;
          toast.success(`${result.name} entrou na carteira.`);
          openCustomer(result.id);
          return null;
        }}
      />
      ) : null}
    </div>
  );
}

function CustomerDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: Omit<Customer, "id">) => string | null;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"pf" | "pj">("pf");
  const [document, setDocument] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("SP");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo cliente</DialogTitle>
          <DialogDescription>
            Use um documento fictício. Esta carteira não sai deste navegador.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Nome" aria-label="Nome" value={name} onChange={(event) => setName(event.target.value)} />
          <Choice
            value={kind}
            onValueChange={(value) => setKind(value as "pf" | "pj")}
            options={[
              { value: "pf", label: "Pessoa física" },
              { value: "pj", label: "Pessoa jurídica" },
            ]}
          />
          <Input
            placeholder={kind === "pj" ? "00.000.000/0000-00" : "000.000.000-00"}
            aria-label="Documento"
            value={document}
            onChange={(event) => setDocument(event.target.value)}
          />
          <Input placeholder="E-mail" aria-label="E-mail" value={email} onChange={(event) => setEmail(event.target.value)} />
          <Input placeholder="Telefone" aria-label="Telefone" value={phone} onChange={(event) => setPhone(event.target.value)} />
          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <Input placeholder="Cidade" aria-label="Cidade" value={city} onChange={(event) => setCity(event.target.value)} />
            <Input placeholder="UF" aria-label="UF" maxLength={2} value={uf} onChange={(event) => setUf(event.target.value)} />
          </div>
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
              const message = onCreate({
                name,
                kind,
                document,
                email,
                phone,
                city,
                state: uf,
              });
              if (message) setError(message);
              else onOpenChange(false);
            }}
          >
            Cadastrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
