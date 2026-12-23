"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Status = { configured: boolean; connected: boolean; admin: boolean };
type Entry = { name: string; path: string; kind: "folder" | "file" };

export function DropboxPick({
  mode,
  disabled,
  onLink,
  onPhotos,
}: {
  mode: "link" | "photos";
  disabled?: boolean;
  onLink?: (url: string) => void;
  onPhotos?: (file: File) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    void fetch("/api/dropbox/status")
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as Status;
      })
      .then((body) => {
        if (!cancel && body) setStatus(body);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  async function load(next: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/dropbox/list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: next }),
      });
      const body = (await response.json().catch(() => null)) as { entries?: Entry[]; error?: string } | null;
      if (!response.ok) throw new Error(body?.error || "Não foi possível ler a pasta.");
      setPath(next);
      setEntries(body?.entries ?? []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível ler a pasta.");
    } finally {
      setBusy(false);
    }
  }

  async function choose(target: string) {
    setBusy(true);
    try {
      if (mode === "link") {
        const response = await fetch("/api/dropbox/link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: target }),
        });
        const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
        if (!response.ok || !body?.url) throw new Error(body?.error || "Não foi possível criar o link.");
        onLink?.(body.url);
        setOpen(false);
        toast.success("Link do Dropbox criado.");
        return;
      }
      const response = await fetch("/api/dropbox/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: target }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Não foi possível puxar as fotos.");
      }
      const blob = await response.blob();
      onPhotos?.(new File([blob], "dropbox.zip", { type: "application/zip" }));
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível usar essa pasta.");
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;
  if (!status.configured) {
    return <p className="text-sm text-muted-foreground">A conexão com o Dropbox ainda não está configurada. O link colado continua valendo.</p>;
  }
  if (!status.connected) {
    return status.admin ? (
      <a href="/api/dropbox/connect" className="text-sm text-primary underline-offset-4 hover:underline">
        Conectar Dropbox
      </a>
    ) : (
      <p className="text-sm text-muted-foreground">O admin ainda não conectou o Dropbox. O link colado continua valendo.</p>
    );
  }

  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-10 px-3"
        disabled={disabled || busy}
        onClick={() => {
          setOpen(true);
          void load("");
        }}
      >
        {mode === "photos" ? "Escolher pasta e puxar fotos" : "Escolher pasta no Dropbox"}
      </Button>
      {status.admin ? (
        <Button
          type="button"
          variant="ghost"
          className="h-10 px-3"
          onClick={() => {
            void fetch("/api/dropbox/disconnect", { method: "POST" }).then(() => {
              setStatus({ ...status, connected: false });
              toast.success("Dropbox desconectado.");
            });
          }}
        >
          Desconectar
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{path || "Dropbox"}</DialogTitle>
            <DialogDescription>
              {mode === "photos" ? "Abra a pasta das fotos e puxe as imagens." : "Abra a pasta e use ela. O site cria o link."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {path ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void load(parent)}>
                Voltar
              </Button>
            ) : null}
            {path ? (
              <Button type="button" disabled={busy} onClick={() => void choose(path)}>
                {mode === "photos" ? "Puxar fotos desta pasta" : "Usar esta pasta"}
              </Button>
            ) : null}
          </div>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {entries.map((entry) => (
              <li key={entry.path}>
                {entry.kind === "folder" ? (
                  <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => void load(entry.path)}>
                    {entry.name}
                  </button>
                ) : mode === "link" ? (
                  <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => void choose(entry.path)}>
                    {entry.name}
                  </button>
                ) : (
                  <span className="block px-2 py-1.5 text-sm text-muted-foreground">{entry.name}</span>
                )}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
