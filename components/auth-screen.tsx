"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ROLE_LABEL } from "@/lib/accounts";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { Field } from "@/components/bits";
import { TintPicker } from "@/components/tint-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Mode = "entrar" | "cadastrar" | "redefinir";

export function AuthScreen() {
  const { login, register, resetPassword } = useStore();
  const [mode, setMode] = useState<Mode>("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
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
      const result = await resetPassword(email, password, currentPassword);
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
      <div className="mx-auto w-full max-w-lg">
        <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-8">
          <div className="flex items-center gap-3">
            {/* The Luckie mark is the studio emblem shipped with the app. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/luckie.png" alt="" className="h-14 w-auto rounded-md bg-[#221f1f]" />
            <span>
              <span className="block font-[family-name:var(--font-script)] text-4xl leading-none">Sync</span>
              <span className="mt-1 block text-sm text-muted-foreground">da venda ao envio</span>
            </span>
          </div>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">
            {mode === "entrar" ? "Entrar" : mode === "cadastrar" ? "Criar conta" : "Redefinir senha"}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            {mode === "entrar"
              ? "Admin vê a operação inteira. Vendedor registra venda, contrato e as próprias visitas. Operador monta e acompanha a produção."
              : mode === "cadastrar"
                ? "Na entrada, a conta nova é de vendedor ou operador. Outra conta de admin nasce em Vendedores, com um admin já entrado."
                : "Informe o e-mail, a senha atual e a senha nova."}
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
            {mode === "redefinir" ? (
              <Field label="Senha atual">
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  className="h-10"
                />
              </Field>
            ) : null}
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
                  {(["vendedor", "operador"] as const).map((item) => (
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
          <div className="mt-6 border-t pt-4">
            <TintPicker surface="page" />
          </div>
        </section>
      </div>
    </div>
  );
}
