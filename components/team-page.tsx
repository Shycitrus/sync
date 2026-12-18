"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field, PageHeader, Pending } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ROLE_LABEL } from "@/lib/accounts";
import { loadProfilePhoto, saveProfilePhoto } from "@/lib/files";
import { useStore } from "@/lib/store";
import type { Seller } from "@/lib/types";

function Portrait({ sellerId, name, className }: { sellerId: string; name: string; className?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let cancel = false;
    let current = "";
    void loadProfilePhoto(sellerId).then((blob) => {
      if (cancel || !blob) return;
      current = URL.createObjectURL(blob);
      setUrl(current);
    });
    return () => {
      cancel = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [sellerId]);
  if (!url) {
    return (
      <span className={`flex items-center justify-center bg-muted font-medium ${className ?? ""}`}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`object-cover ${className ?? ""}`} />
  );
}

export function TeamPage() {
  const { ready, state } = useStore();
  if (!ready || !state) return <Pending />;
  const people = [...state.sellers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Contas" title="Equipe" />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((person) => {
          const email = state.accounts.find((account) => account.sellerId === person.id)?.email ?? "";
          return (
            <li key={person.id}>
              <Link href={`/equipe/${person.id}`} className="flex gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40">
                <Portrait sellerId={person.id} name={person.name} className="size-14 shrink-0 rounded-full" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{person.name}</span>
                  <span className="block text-sm text-muted-foreground">{ROLE_LABEL[person.role]}</span>
                  <span className="block truncate text-sm">{person.phone || "Sem telefone"}</span>
                  <span className="block truncate text-sm text-muted-foreground">{email || "Sem e-mail"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TeamProfile({ sellerId }: { sellerId: string }) {
  const { ready, state, viewerId, updateProfile } = useStore();
  const [photo, setPhoto] = useState(0);
  if (!ready || !state) return <Pending />;
  const seller = state.sellers.find((person) => person.id === sellerId) ?? null;
  if (!seller) return <p className="text-sm text-muted-foreground">Perfil não encontrado.</p>;
  const email = state.accounts.find((account) => account.sellerId === seller.id)?.email ?? "";
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  const canEdit = viewer?.role === "admin" || viewer?.id === seller.id;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ROLE_LABEL[seller.role]} title={seller.name} />
      <section className="flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-start">
        <Portrait key={photo} sellerId={seller.id} name={seller.name} className="size-24 rounded-full" />
        <div className="min-w-0 text-sm">
          <p>{email || "Sem e-mail"}</p>
          <p className="text-muted-foreground">{seller.phone || "Sem telefone"}</p>
          {seller.about ? <p className="mt-2">{seller.about}</p> : null}
        </div>
      </section>
      {canEdit ? <ProfileForm seller={seller} onSave={updateProfile} onPhoto={() => setPhoto((value) => value + 1)} /> : null}
    </div>
  );
}

function ProfileForm({
  seller,
  onSave,
  onPhoto,
}: {
  seller: Seller;
  onSave: (sellerId: string, phone: string, about: string) => { ok: boolean; message: string };
  onPhoto: () => void;
}) {
  const [phone, setPhone] = useState(seller.phone);
  const [about, setAbout] = useState(seller.about ?? "");

  return (
    <form
      className="grid max-w-lg gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const result = onSave(seller.id, phone, about);
        if (!result.ok) toast.error(result.message);
        else toast.success(result.message);
      }}
    >
      <Field label="Telefone">
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} className="h-10" />
      </Field>
      <Field label="Sobre">
        <Textarea value={about} onChange={(event) => setAbout(event.target.value)} />
      </Field>
      <Field label="Foto">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="block w-full text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void saveProfilePhoto(seller.id, file)
              .then(() => {
                onPhoto();
                toast.success("Foto atualizada.");
              })
              .catch(() => toast.error("Não foi possível guardar a foto."));
          }}
        />
      </Field>
      <div>
        <Button type="submit" className="h-10 px-3">
          Salvar
        </Button>
      </div>
    </form>
  );
}
