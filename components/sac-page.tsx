"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/format";
import { findGraduate, findSale, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { SupportTicket, TicketCategory, TicketStatus } from "@/lib/types";

const CATEGORIES: { value: TicketCategory; label: string }[] = [
  { value: "produto", label: "Produto" },
  { value: "acessorio", label: "Acessório" },
  { value: "entrega", label: "Entrega" },
  { value: "pagamento", label: "Pagamento" },
  { value: "album", label: "Álbum" },
  { value: "outro", label: "Outro" },
];

const STATUSES: { value: TicketStatus; label: string }[] = [
  { value: "aberto", label: "Aberto" },
  { value: "andamento", label: "Em andamento" },
  { value: "resolvido", label: "Resolvido" },
];

function categoryLabel(value: TicketCategory): string {
  return CATEGORIES.find((item) => item.value === value)?.label ?? value;
}

function statusLabel(value: TicketStatus): string {
  return STATUSES.find((item) => item.value === value)?.label ?? value;
}

export function SacPage() {
  const { ready, state, viewerId, refreshOperation } = useStore();
  const [saleId, setSaleId] = useState("");
  const [category, setCategory] = useState<TicketCategory>("album");
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<TicketStatus>("aberto");
  const [error, setError] = useState("");
  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;

  const sales = useMemo(() => {
    if (!state || !viewer) return [];
    return state.sales.filter((sale) => viewer.role !== "vendedor" || sale.sellerId === viewer.id);
  }, [state, viewer]);

  const tickets = useMemo(() => {
    if (!state) return [];
    const saleIds = new Set(sales.map((sale) => sale.id));
    return (state.tickets ?? []).filter((ticket) => saleIds.has(ticket.saleId));
  }, [sales, state]);

  const found = useMemo(() => {
    const text = query.trim().toLocaleLowerCase("pt-BR");
    if (!text || !state) return tickets;
    return tickets.filter((ticket) => {
      const sale = findSale(state, ticket.saleId);
      const graduate = findGraduate(state, ticket.graduateId);
      const hay = `${ticket.number} ${sale?.number ?? ""} ${graduate?.name ?? ""}`.toLocaleLowerCase("pt-BR");
      return hay.includes(text);
    });
  }, [query, state, tickets]);

  if (!ready || !state) return <Pending />;
  if (!viewer) return <PageHeader title="SAC" description="Entre para ver o atendimento." />;

  const selectedSale = sales.find((sale) => sale.id === saleId) ?? sales[0] ?? null;
  const owners = state.sellers.filter((person) => person.role === "admin" || person.role === "operador" || person.role === "vendedor");
  const ownerValue = owners.some((person) => person.id === ownerId) ? ownerId : viewer.id;
  const open = tickets.find((ticket) => ticket.id === openId) ?? null;
  const events = open ? (state.ticketEvents ?? []).filter((event) => event.ticketId === open.id) : [];

  async function post(path: string, body: object) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as { error?: string; ticket?: SupportTicket } | null;
    if (!response.ok) {
      setError(data?.error || "Não foi possível guardar o atendimento.");
      return null;
    }
    await refreshOperation();
    setError("");
    return data?.ticket ?? null;
  }

  async function saveTicket() {
    if (!selectedSale) {
      setError("Escolha o contrato do formando.");
      return;
    }
    const ticket = await post("/api/sac/tickets", {
      saleId: selectedSale.id,
      category,
      description,
      ownerId: ownerValue,
    });
    if (!ticket) return;
    setDescription("");
    setOpenId(ticket.id);
    toast.success(`Protocolo ${ticket.number} aberto.`);
  }

  async function saveUpdate() {
    if (!open) return;
    const ticket = await post("/api/sac/update", {
      ticketId: open.id,
      status,
      ownerId: open.ownerId,
      note,
    });
    if (!ticket) return;
    setNote("");
    toast.success("Interação registrada.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SAC"
        title="Atendimento"
        description="Cada protocolo fica ligado ao contrato do formando. A busca encontra nome, contrato ou protocolo."
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <form
        className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void saveTicket();
        }}
      >
        <Field label="Contrato">
          <Choice
            label="Contrato"
            value={selectedSale?.id ?? ""}
            onValueChange={setSaleId}
            options={sales.map((sale) => {
              const graduate = findGraduate(state, sale.graduateId);
              return { value: sale.id, label: `${sale.number} · ${graduate?.name ?? "Formando"}` };
            })}
          />
        </Field>
        <Field label="Categoria">
          <Choice label="Categoria" value={category} onValueChange={(value) => setCategory(value as TicketCategory)} options={CATEGORIES} />
        </Field>
        <Field label="Responsável">
          <Choice
            label="Responsável"
            value={ownerValue}
            onValueChange={setOwnerId}
            options={owners.map((person) => ({ value: person.id, label: person.name }))}
          />
        </Field>
        <Field label="Descrição">
          <Input value={description} onChange={(event) => setDescription(event.target.value)} className="h-10" />
        </Field>
        <div className="flex items-end">
          <Button type="submit" className="h-10 px-3">
            Abrir protocolo
          </Button>
        </div>
      </form>

      <Field label="Buscar">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome, contrato ou protocolo"
          className="h-10"
        />
      </Field>
      {sales.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum contrato para abrir atendimento.</p> : null}
      {tickets.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum protocolo ainda.</p> : null}
      {tickets.length > 0 && found.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum protocolo com essa busca.</p> : null}
      <ul className="space-y-3">
        {found.map((ticket) => {
          const sale = findSale(state, ticket.saleId);
          const graduate = findGraduate(state, ticket.graduateId);
          const owner = findSeller(state, ticket.ownerId);
          return (
            <li key={ticket.id}>
              <button
                type="button"
                className="w-full rounded-xl bg-card p-4 text-left ring-1 ring-foreground/10"
                onClick={() => {
                  setOpenId(ticket.id);
                  setStatus(ticket.status);
                }}
              >
                <p className="font-medium">
                  {ticket.number} · {graduate?.name ?? "Formando"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {sale?.number ?? "Contrato"} · {categoryLabel(ticket.category)} · {statusLabel(ticket.status)} · {owner?.name ?? "Responsável"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Aberto em {formatDay(ticket.openedOn)} · atualizado em {formatDay(ticket.updatedOn)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      {open && found.some((ticket) => ticket.id === open.id) ? (
        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">
            {open.number} · {findSale(state, open.saleId)?.number ?? "Contrato"}
          </h2>
          <p className="text-sm">{open.description}</p>
          {viewer.role !== "operador" ? (
            <p className="text-sm text-muted-foreground">
              <Link href={`/vendas/${open.saleId}`} className="underline">
                Abrir o contrato
              </Link>
            </p>
          ) : null}
          <Field label="Status">
            <Choice label="Status" value={status} onValueChange={(value) => setStatus(value as TicketStatus)} options={STATUSES} />
          </Field>
          <Field label="Interação">
            <Input value={note} onChange={(event) => setNote(event.target.value)} className="h-10" />
          </Field>
          <Button type="button" className="h-10 px-3" onClick={() => void saveUpdate()}>
            Registrar interação
          </Button>
          <h3 className="text-sm font-medium">Histórico</h3>
          {events.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma interação ainda.</p> : null}
          <ul className="space-y-1 text-sm">
            {[...events].reverse().map((event) => {
              const actor = findSeller(state, event.actorId);
              return (
                <li key={event.id}>
                  {formatDay(event.on)} · {statusLabel(event.status)} · {actor?.name ?? "—"} · {event.note}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
