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
import type { Role } from "@/lib/types";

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
        description={seller.phone ? `${seller.phone}. As próximas visitas ficam neste perfil.` : "As próximas visitas ficam neste perfil."}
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
        description="Cada vendedor vê só as próprias visitas. Aqui também entram novos admins, e um perfil já cadastrado pode passar a admin."
      />
      {sellers.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum vendedor ainda. A conta criada abaixo entra nesta lista.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sellers.map((seller) => {
            const upcoming = state.visits.filter((visit) => visit.sellerId === seller.id && visit.on >= today).length;
            const account = state.accounts.find((item) => item.sellerId === seller.id);
            return (
              <li key={seller.id}>
                <Link
                  href={`/vendedores/${seller.id}`}
                  className="block h-full rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40"
                >
                  <span className="block font-medium">{seller.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{account?.email ?? seller.phone}</span>
                  <span className="mt-3 block text-sm">
                    {upcoming === 0 ? "Nenhuma visita marcada" : `${upcoming} visita${upcoming > 1 ? "s" : ""} marcada${upcoming > 1 ? "s" : ""}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <AdminRoster />
      <NewAccount />
      <PasswordReset accounts={state.accounts} sellers={state.sellers} />
    </div>
  );
}

function AdminRoster() {
  const { state, setAccountRole } = useStore();
  const [error, setError] = useState("");
  if (!state) return null;
  const admins = state.sellers.filter((person) => person.role === "admin");
  const others = state.accounts
    .map((account) => ({ account, person: state.sellers.find((seller) => seller.id === account.sellerId) ?? null }))
    .filter((row) => row.person && row.person.role !== "admin");

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">Administradores</h2>
      {admins.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum admin neste navegador.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {admins.map((person) => {
            const account = state.accounts.find((item) => item.sellerId === person.id);
            return (
              <li key={person.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                <span className="block font-medium">{person.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{account?.email ?? "Admin"}</span>
              </li>
            );
          })}
        </ul>
      )}
      {others.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Tornar um perfil cadastrado admin</h3>
          <ul className="divide-y rounded-xl bg-card ring-1 ring-foreground/10">
            {others.map(({ account, person }) => (
              <li key={account.email} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block text-sm font-medium">{person?.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {person ? ROLE_LABEL[person.role] : "Conta"} · {account.email}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3"
                  onClick={() => {
                    void (async () => {
                      const result = await setAccountRole(account.email, "admin");
                      if (!result.ok) {
                        setError(result.message);
                        return;
                      }
                      setError("");
                      toast.success(result.message);
                    })();
                  }}
                >
                  Tornar admin
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function NewAccount() {
  const { addAccount } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState<Role>("vendedor");
  const [error, setError] = useState("");

  return (
    <form
      className="grid max-w-xl gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
      onSubmit={(event) => {
        event.preventDefault();
        if (password !== confirm) {
          setError("As senhas não são iguais.");
          return;
        }
        void (async () => {
          const result = await addAccount({ name, email, role, password, phone });
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setError("");
          setName("");
          setEmail("");
          setPhone("");
          setPassword("");
          setConfirm("");
          toast.success(result.message);
        })();
      }}
    >
      <h2 className="text-sm font-medium">Nova conta</h2>
      <p className="text-sm text-muted-foreground">
        Escolha admin, vendedor ou operador. A pessoa entra com o e-mail e a senha definidos aqui. Você continua no login de admin.
      </p>
      <Field label="Nome">
        <Input value={name} onChange={(event) => setName(event.target.value)} className="h-10" />
      </Field>
      <Field label="E-mail">
        <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-10" />
      </Field>
      <Field label="Telefone" hint="Opcional">
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} className="h-10" inputMode="tel" />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Tipo de conta</legend>
        <div className="flex flex-wrap gap-2">
          {(["vendedor", "operador", "admin"] as const).map((item) => (
            <Button key={item} type="button" variant={role === item ? "default" : "outline"} className="h-9 px-3" onClick={() => setRole(item)}>
              {ROLE_LABEL[item]}
            </Button>
          ))}
        </div>
      </fieldset>
      <Field label="Senha">
        <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-10" />
      </Field>
      <Field label="Confirmar senha">
        <Input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="h-10" />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" className="h-10 px-3">
          Criar conta
        </Button>
      </div>
    </form>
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
