"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadDiplomaFile, saveDiplomaFile } from "@/lib/files";

export function DiplomaEditor({
  montageId,
  title,
  description,
  personName,
  onSaved,
}: {
  montageId: string;
  title: string;
  description: string;
  personName: string;
  onSaved?: (person: string) => void;
}) {
  const [person, setPerson] = useState(personName);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    void loadDiplomaFile(montageId).then((file) => {
      if (!cancel) setName(file?.name ?? "");
    });
    return () => {
      cancel = true;
    };
  }, [montageId]);

  async function upload(file: File | undefined) {
    if (!file) return;
    const who = person.trim();
    if (who.length < 2) {
      toast.error("Escreva o nome do diploma.");
      return;
    }
    setBusy(true);
    try {
      await saveDiplomaFile(montageId, file);
      setName(file.name);
      onSaved?.(who);
      toast.success("Arquivo do diploma enviado para a produção.");
    } catch {
      toast.error("Não foi possível guardar o arquivo do diploma.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const file = await loadDiplomaFile(montageId);
    if (!file) {
      toast.error("Envie o arquivo do diploma primeiro.");
      return;
    }
    const url = URL.createObjectURL(file.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name || "diploma";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Montagem"
        title={title}
        description={description}
        actions={
          <Link href="/montagens" className={buttonVariants({ variant: "outline", className: "h-10 px-3" })}>
            Todas as montagens
          </Link>
        }
      />
      <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="text-sm font-medium">Arquivo do diploma</h2>
        <Field label="Nome no diploma">
          <Input value={person} onChange={(event) => setPerson(event.target.value)} className="h-10 max-w-md" />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <label className={buttonVariants({ variant: "outline", className: "h-10 cursor-pointer px-3" })}>
            {busy ? "Enviando…" : name ? "Trocar arquivo" : "Subir arquivo"}
            <input
              type="file"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void upload(file);
              }}
            />
          </label>
          {name ? (
            <Button type="button" variant="outline" onClick={() => void download()}>
              Baixar
            </Button>
          ) : null}
        </div>
        <p className="text-sm">{name || "Nenhum arquivo enviado."}</p>
      </section>
    </div>
  );
}
