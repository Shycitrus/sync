"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ROLE_LABEL, SAMPLE_PASSWORD, sampleLogins } from "@/lib/accounts";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Mode = "entrar" | "cadastrar" | "redefinir";

export function AuthScreen() {
  const { login, register, resetPassword } = useStore();
  const [mode, setMode] = useState<Mode>("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState<Role>("vendedor");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (mode === "entrar") {
        const result = await login(email, password);
        if (!result.ok) setError(result.message);
        return;
      }
      if (password !== confirm) {
        setError("As senhas não são iguais.");
        return;
      }
      if (mode === "cadastrar") {
        const result = await register({ name, email, role, password });
        if (!result.ok) setError(result.message);
        else toast.success(result.message);
        return;
      }
      const result = await resetPassword(email, password);
      if (!result.ok) setError(result.message);
      else {
        toast.success("Senha redefinida. Entre com a senha nova.");
        setMode("entrar");
        setPassword("");
        setConfirm("");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-svh bg-background px-4 py-10 text-foreground">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-8">
          <p className="text-xs font-medium tracking-wide text-primary uppercase">Prumo Formaturas</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {mode === "entrar" ? "Entrar" : mode === "cadastrar" ? "Criar conta" : "Redefinir senha"}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            {mode === "entrar"
              ? "Admin vê a operação inteira. Vendedor registra venda, contrato, formando e as próprias visitas. Operador monta, acompanha a produção e os formandos."
              : mode === "cadastrar"
                ? "A conta fica neste navegador, junto com a carteira de exemplo. Escolha admin, vendedor ou operador."
                : "Informe o e-mail da conta e a senha nova. Ela vale neste navegador."}
          </p>
          <form
            className="mt-6 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {mode === "cadastrar" ? (
              <Field label="Nome">
                <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="h-10" />
              </Field>
            ) : null}
            <Field label="E-mail">
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                className="h-10"
              />
            </Field>
            <Field label={mode === "redefinir" ? "Nova senha" : "Senha"}>
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "entrar" ? "current-password" : "new-password"}
                className="h-10"
              />
            </Field>
            {mode !== "entrar" ? (
              <Field label="Confirmar senha">
                <Input
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  className="h-10"
                />
              </Field>
            ) : null}
            {mode === "cadastrar" ? (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Tipo de conta</legend>
                <div className="flex flex-wrap gap-2">
                  {(["admin", "vendedor", "operador"] as const).map((item) => (
                    <Button
                      key={item}
                      type="button"
                      variant={role === item ? "default" : "outline"}
                      aria-pressed={role === item}
                      onClick={() => setRole(item)}
                    >
                      {ROLE_LABEL[item]}
                    </Button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" disabled={busy} className="h-10 px-3">
                {busy ? "Aguarde…" : mode === "entrar" ? "Entrar" : mode === "cadastrar" ? "Cadastrar" : "Redefinir senha"}
              </Button>
              {mode !== "entrar" ? (
                <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setMode("entrar")}>
                  Voltar ao login
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setMode("cadastrar")}>
                    Criar conta
                  </Button>
                  <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setMode("redefinir")}>
                    Redefinir senha
                  </Button>
                </>
              )}
            </div>
          </form>
        </section>
        <aside className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="text-sm font-medium">Logins de exemplo</h2>
          <p className="mt-1 text-sm text-muted-foreground">Senha de todos: {SAMPLE_PASSWORD}</p>
          <ul className="mt-4 space-y-2">
            {sampleLogins().map((login) => (
              <li key={login.email}>
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left ring-1 ring-foreground/10 hover:ring-primary/40"
                  onClick={() => {
                    setMode("entrar");
                    setEmail(login.email);
                    setPassword(SAMPLE_PASSWORD);
                    setError("");
                  }}
                >
                  <span className="block text-sm font-medium">{login.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {ROLE_LABEL[login.role]} · {login.email}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
