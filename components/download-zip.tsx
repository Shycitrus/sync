"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ZipRequest } from "@/lib/zip-request";

export function DownloadZipButton({
  filename,
  prepare,
  label = "Baixar ZIP da OS",
}: {
  filename: string;
  prepare: () => ZipRequest | null;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    const payload = prepare();
    if (!payload) return;
    setBusy(true);
    try {
      const response = await fetch("/api/os-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        toast.error(data?.error || "Não foi possível montar o ZIP.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Não foi possível montar o ZIP.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" onClick={download} disabled={busy}>
      <DownloadIcon />
      {busy ? "Montando ZIP…" : label}
    </Button>
  );
}
