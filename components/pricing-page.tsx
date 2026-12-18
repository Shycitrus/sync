"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moneyInput, parseDecimal } from "@/lib/format";
import { PRICE_KEYS, priceFor, priceLabel } from "@/lib/prices";
import { useStore } from "@/lib/store";
import type { PriceKey, PriceTable } from "@/lib/types";

export function PricingPage() {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (viewer?.role !== "admin") {
    return <p className="text-sm text-muted-foreground">A precificação fica com o admin.</p>;
  }
  return <PricingEditor />;
}

function PricingEditor() {
  const { state, setPrices } = useStore();
  const people = state?.sellers ?? [];
  const [who, setWho] = useState("todos");
  const [draft, setDraft] = useState<Record<PriceKey, string>>(() => draftFor(state?.prices, "todos"));
  const [error, setError] = useState("");
  if (!state) return null;
  const person = people.find((item) => item.id === who) ?? null;
  const own = who !== "todos" && Boolean(state.prices.users[who]);

  function choose(next: string) {
    setWho(next);
    setDraft(draftFor(state?.prices, next));
    setError("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin"
        title="Precificação"
        description="O preço de todos vale para quem não tem um preço próprio. Enquanto um valor não for gravado, a venda mostra A definir."
      />
      <form
        className="grid max-w-xl gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
        onSubmit={(event) => {
          event.preventDefault();
          const table: PriceTable = {};
          for (const key of PRICE_KEYS) {
            const text = draft[key].trim();
            if (!text) continue;
            const number = parseDecimal(text);
            if (number === null) {
              setError(`O preço de ${priceLabel(key)} não está válido.`);
              return;
            }
            table[key] = number;
          }
          const result = setPrices(who, table);
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setError("");
          toast.success(result.message);
        }}
      >
        <Field label="Para quem">
          <select
            value={who}
            onChange={(event) => choose(event.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="todos">Todos</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </Field>
        {PRICE_KEYS.map((key) => (
          <Field key={key} label={priceLabel(key)}>
            <Input
              inputMode="decimal"
              value={draft[key]}
              placeholder="A definir"
              onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              className="h-10"
            />
          </Field>
        ))}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="h-10 px-3">
            Salvar preços
          </Button>
          {own && person ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 px-3"
              onClick={() => {
                const result = setPrices(who, null);
                if (!result.ok) {
                  setError(result.message);
                  return;
                }
                setError("");
                setDraft(draftFor(state.prices, "todos"));
                toast.success(result.message);
              }}
            >
              Usar o preço de todos
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

function draftFor(book: { all: PriceTable; users: Record<string, PriceTable> } | undefined, who: string): Record<PriceKey, string> {
  const source = book ?? { all: {}, users: {} };
  return Object.fromEntries(
    PRICE_KEYS.map((key) => {
      const value = priceFor(source, who === "todos" ? "" : who, key);
      return [key, value === null ? "" : moneyInput(value)];
    }),
  ) as Record<PriceKey, string>;
}
