"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader } from "@/components/bits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildDiploma } from "@/lib/diploma";
import { coverDraft } from "@/lib/magazine";
import type { Graduate, Montage } from "@/lib/types";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function DiplomaEditor({
  montage,
  graduate,
  title,
  description,
  commit,
}: {
  montage: Montage;
  graduate: Graduate | null;
  title: string;
  description: string;
  commit: (next: Montage) => void;
}) {
  const cover = montage.pages.find((page) => page.kind === "capa") ?? coverDraft(graduate);
  const [busy, setBusy] = useState(false);

  function patch(field: "title" | "subtitle" | "line", value: string) {
    if (cover.kind !== "capa") return;
    const next = { ...cover, [field]: value };
    const pages = montage.pages.some((page) => page.id === cover.id)
      ? montage.pages.map((page) => (page.id === cover.id ? next : page))
      : [next, ...montage.pages.filter((page) => page.kind !== "capa")];
    commit({ ...montage, pages });
  }

  async function generate() {
    setBusy(true);
    try {
      const file = await buildDiploma({
        name: cover.kind === "capa" ? cover.title : graduate?.name ?? "",
        course: cover.kind === "capa" ? cover.subtitle : graduate?.course ?? "",
        institution: cover.kind === "capa" ? cover.line : graduate?.institution ?? "",
      });
      const slug = (graduate?.name || "diploma")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      download(file, `diploma-${slug || "formatura"}.pdf`);
      toast.success("Diploma gerado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o diploma.");
    } finally {
      setBusy(false);
    }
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
        <h2 className="text-sm font-medium">Diploma</h2>
        <p className="text-sm text-muted-foreground">A lâmina sai com o nome, o curso e a escola do formando.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome">
            <Input value={cover.kind === "capa" ? cover.title : ""} onChange={(event) => patch("title", event.target.value)} />
          </Field>
          <Field label="Curso e turma">
            <Input value={cover.kind === "capa" ? cover.subtitle : ""} onChange={(event) => patch("subtitle", event.target.value)} />
          </Field>
          <Field label="Escola">
            <Input value={cover.kind === "capa" ? cover.line : ""} onChange={(event) => patch("line", event.target.value)} />
          </Field>
        </div>
        <Button type="button" disabled={busy} onClick={() => void generate()}>
          {busy ? "Montando…" : "Gerar diploma"}
        </Button>
      </section>
    </div>
  );
}
