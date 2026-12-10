"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader, Pending } from "@/components/bits";
import { GraduateFields, emptyGraduate, graduateToDraft } from "@/components/graduate-fields";
import { StudentFileField } from "@/components/student-file";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PRODUCTS } from "@/lib/catalog";
import { saveStudentFile } from "@/lib/files";
import { formatDay } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Graduate, GraduateDraft } from "@/lib/types";

export function GraduatesPage() {
  const { ready, state, focus, setFocus, saveGraduate } = useStore();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  if (!ready || !state) return <Pending />;
  const term = query.trim().toLocaleLowerCase("pt-BR");
  const graduates = state.graduates
    .filter((graduate) => {
      if (!term) return true;
      const hay = `${graduate.name} ${graduate.course} ${graduate.institution} ${graduate.className} ${graduate.city}`.toLocaleLowerCase("pt-BR");
      return hay.includes(term);
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const selected = focus?.type === "graduate"
    ? state.graduates.find((graduate) => graduate.id === focus.id) ?? null
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Carteira"
        title="Formandos"
        description="Quem recebe a visita em casa. A venda pode nascer daqui ou no cadastro feito na hora, na sala do formando."
        actions={
          <Button type="button" className="h-10 px-3" onClick={() => setCreating(true)}>
            Novo formando
          </Button>
        }
      />
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nome, curso ou escola"
        aria-label="Buscar formandos"
        className="h-10 max-w-md bg-card"
      />
      {graduates.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Nenhum formando com esse filtro.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {graduates.map((graduate) => {
            const sales = state.sales.filter((sale) => sale.graduateId === graduate.id);
            return (
              <li key={graduate.id}>
                <button
                  type="button"
                  onClick={() => setFocus({ type: "graduate", id: graduate.id })}
                  className="h-full w-full rounded-xl bg-card p-4 text-left ring-1 ring-foreground/10 hover:ring-primary/40"
                >
                  <span className="block font-medium">{graduate.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {graduate.course} · {graduate.institution}
                    {graduate.className ? ` · ${graduate.className}` : ""}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {graduate.city}/{graduate.state}
                    {graduate.nextVisit ? ` · visita ${formatDay(graduate.nextVisit)}` : ""}
                  </span>
                  <span className="mt-3 block text-sm">
                    {graduate.fileName || "Sem arquivo"}
                    {" · "}
                    {sales.length === 0 ? "sem contrato" : `${sales.length} contrato${sales.length > 1 ? "s" : ""}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating ? (
        <Dialog open onOpenChange={(open) => !open && setCreating(false)}>
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Novo formando</DialogTitle>
              <DialogDescription>
                Um arquivo basta para concluir. Ele fica neste navegador e segue para a produção.
              </DialogDescription>
            </DialogHeader>
            <GraduateForm
              initial={emptyGraduate()}
              requireFile
              submitLabel="Cadastrar"
              onSubmit={async (draft, file) => {
                if (!file) {
                  toast.error("Envie um arquivo para concluir o cadastro. Um arquivo basta.");
                  return;
                }
                const result = saveGraduate(null, draft, file.name);
                if (!result.ok) {
                  toast.error(result.message);
                  return;
                }
                try {
                  await saveStudentFile(result.data.id, file);
                } catch {
                  toast.error("A ficha entrou, mas o arquivo não ficou salvo. Envie de novo.");
                  return;
                }
                toast.success(result.message);
                setCreating(false);
                setFocus({ type: "graduate", id: result.data.id });
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {selected ? (
        <Sheet open onOpenChange={(open) => !open && setFocus(null)}>
          <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>{selected.name}</SheetTitle>
              <SheetDescription>
                {selected.course} · {selected.institution}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <GraduateForm
                key={selected.id}
                initial={graduateToDraft(selected)}
                existingFile={selected.fileName}
                submitLabel="Salvar ficha"
                onSubmit={async (draft, file) => {
                  const result = saveGraduate(selected.id, draft, file ? file.name : null);
                  if (!result.ok) {
                    toast.error(result.message);
                    return;
                  }
                  if (file) {
                    try {
                      await saveStudentFile(selected.id, file);
                    } catch {
                      toast.error("A ficha foi salva, mas o arquivo novo não ficou neste navegador.");
                      return;
                    }
                  }
                  toast.success(result.message);
                }}
              />
              <div>
                <h3 className="text-sm font-medium">Contratos</h3>
                <GraduateSales graduate={selected} />
              </div>
              <Link
                href={`/vender?formando=${selected.id}`}
                className={buttonVariants({ className: "h-10 px-3" })}
              >
                Nova venda nesta casa
              </Link>
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}

function GraduateSales({ graduate }: { graduate: Graduate }) {
  const { state } = useStore();
  const sales = state?.sales.filter((sale) => sale.graduateId === graduate.id) ?? [];
  if (sales.length === 0) {
    return <p className="mt-2 text-sm text-muted-foreground">Nenhuma venda ainda.</p>;
  }
  return (
    <ul className="mt-2 space-y-2">
      {sales.map((sale) => (
        <li key={sale.id}>
          <Link href={`/vendas/${sale.id}`} className="block rounded-lg px-2 py-2 text-sm hover:bg-muted">
            <span className="font-medium">{sale.number}</span>
            <span className="mt-0.5 block text-muted-foreground">
              {sale.items.map((item) => PRODUCTS[item.kind].label).join(", ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GraduateForm({
  initial,
  existingFile,
  requireFile = false,
  submitLabel,
  onSubmit,
}: {
  initial: GraduateDraft;
  existingFile?: string;
  requireFile?: boolean;
  submitLabel: string;
  onSubmit: (draft: GraduateDraft, file: File | null) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (requireFile && !file && !existingFile) {
          setError("Envie um arquivo para concluir o cadastro. Um arquivo basta.");
          return;
        }
        setError("");
        onSubmit(draft, file);
      }}
    >
      <GraduateFields value={draft} onChange={setDraft} />
      <StudentFileField existingName={existingFile} file={file} onFile={setFile} onReject={setError} />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-10 px-3">
        {submitLabel}
      </Button>
    </form>
  );
}
