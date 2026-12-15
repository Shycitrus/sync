"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ROLE_LABEL } from "@/lib/accounts";
import { Field, PageHeader, Pending } from "@/components/bits";
import { VisitList } from "@/components/visit-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { todayStamp } from "@/lib/dates";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";

export function SellerProfile({ sellerId }: { sellerId: string }) {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const seller = findSeller(state, sellerId);
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (!seller || seller.role !== "vendedor") {
    return <p className="text-sm text-muted-foreground">Vendedor não encontrado.</p>;
  }
  if (viewer?.role === "vendedor" && viewer.id !== seller.id) {
    return (
      <p className="text-sm text-muted-foreground">
        As visitas de {seller.name} ficam no perfil dele. O admin também vê essa agenda.
      </p>
    );
  }
  const today = todayStamp();
  const upcoming = state.visits.filter((visit) => visit.sellerId === seller.id && visit.on >= today);
  const contracts = state.sales.filter((sale) => sale.sellerId === seller.id);
  const admin = viewer?.role === "admin";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Vendedor"
        title={seller.name}
        description={`${seller.phone}. As próximas visitas ficam neste perfil.`}
        actions={
          admin ? (
            <Link href={`/visitas?vendedor=${seller.id}`} className={buttonVariants({ className: "h-10 px-3" })}>
              Agendar visita
            </Link>
          ) : null
        }
      />
      <VisitList
        visits={upcoming}
        showSeller={false}
        canSell
        canCancel={admin}
        empty="Nenhuma visita marcada para este vendedor."
      />
      <section>
        <h2 className="text-sm font-medium">Contratos</h2>
        {contracts.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nenhuma venda deste vendedor ainda.</p>
        ) : (
          <ul className="mt-2 divide-y rounded-xl bg-card ring-1 ring-foreground/10">
            {contracts.map((sale) => {
              const graduate = findGraduate(state, sale.graduateId);
              return (
                <li key={sale.id}>
                  <Link href={`/vendas/${sale.id}`} className="block px-4 py-3 text-sm hover:bg-muted/60">
                    <span className="font-medium">{sale.number}</span>
                    <span className="mt-0.5 block text-muted-foreground">{graduate?.name ?? "Formando"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export function SellersPage() {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  if (viewer?.role === "vendedor") return <SellerProfile sellerId={viewer.id} />;
  const today = todayStamp();
  const sellers = state.sellers.filter((person) => person.role === "vendedor");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Equipe"
        title="Vendedores"
        description="Cada vendedor vê só as próprias visitas. Aqui o admin vê a equipe e redefine a senha de uma conta."
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sellers.map((seller) => {
          const upcoming = state.visits.filter((visit) => visit.sellerId === seller.id && visit.on >= today).length;
          return (
            <li key={seller.id}>
              <Link
                href={`/vendedores/${seller.id}`}
                className="block h-full rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40"
              >
                <span className="block font-medium">{seller.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{seller.phone}</span>
                <span className="mt-3 block text-sm">
                  {upcoming === 0 ? "Nenhuma visita marcada" : `${upcoming} visita${upcoming > 1 ? "s" : ""} marcada${upcoming > 1 ? "s" : ""}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <PasswordReset accounts={state.accounts} sellers={state.sellers} />
    </div>
  );
}

function PasswordReset({
  accounts,
  sellers,
}: {
  accounts: { email: string; sellerId: string }[];
  sellers: { id: string; name: string; role: "admin" | "vendedor" | "operador" }[];
}) {
  const { resetPassword } = useStore();
  const [email, setEmail] = useState(accounts[0]?.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  return (
    <form
      className="grid max-w-xl gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
      onSubmit={(event) => {
        event.preventDefault();
        void (async () => {
          const result = await resetPassword(email, password);
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setError("");
          setPassword("");
          toast.success(result.message);
        })();
      }}
    >
      <h2 className="text-sm font-medium">Redefinir senha</h2>
      <Field label="Conta">
        <select
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          {accounts.map((account) => {
            const person = sellers.find((seller) => seller.id === account.sellerId);
            return (
              <option key={account.email} value={account.email}>
                {person?.name ?? account.email} · {person ? ROLE_LABEL[person.role] : "Conta"} · {account.email}
              </option>
            );
          })}
        </select>
      </Field>
      <Field label="Nova senha">
        <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-10" />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" className="h-10 px-3">
          Salvar senha
        </Button>
      </div>
    </form>
  );
}
