"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader, Pending } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { PRODUCTS } from "@/lib/catalog";
import { findGraduate, findSeller, unitLabel } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { ItemKind, Montage } from "@/lib/types";

const START: { kind: ItemKind; label: string }[] = [
  { kind: "revista", label: "Nova revista" },
  { kind: "album", label: "Novo álbum" },
  { kind: "diploma", label: "Novo diploma" },
  { kind: "foto_tela", label: "Nova foto-tela" },
];

function mountable(kind: ItemKind): boolean {
  return kind === "album" || kind === "album_estojo" || kind === "revista" || kind === "diploma" || kind === "foto_tela";
}

function task(kind: ItemKind): string {
  if (kind === "revista") return "Booklet 24 × 30 cm";
  if (kind === "diploma") return "Enviar o arquivo do diploma";
  if (kind === "foto_tela") return "Recorte ou escala em 30×40 ou 40×30";
  return "Fotos do álbum, exclusão e PDF na medida";
}

function blank(id: string, kind: ItemKind): Montage {
  return {
    id,
    saleId: "",
    itemId: id,
    kind,
    title: kind === "diploma" ? "" : PRODUCTS[kind].label,
    photos: [],
    excluded: [],
    canvasFormat: "30x40",
    canvasFit: "recorte",
    canvasPhotoId: "",
    cropX: 0.5,
    cropY: 0.5,
    pages: [],
    useTemplates: false,
    templates: [],
    albumFormat: "305x235",
  };
}

export function MontagesPage() {
  const { ready, state, updateMontage } = useStore();
  const router = useRouter();
  if (!ready || !state) return <Pending />;

  function openFresh(kind: ItemKind) {
    const id = crypto.randomUUID();
    const result = updateMontage(blank(id, kind));
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    router.push(`/montagens/${id}`);
  }

  const jobs = state.sales
    .filter((sale) => sale.cancelled !== true)
    .flatMap((sale) => sale.items.filter((item) => mountable(item.kind)).map((item) => ({ sale, item })))
    .sort((a, b) => a.sale.number.localeCompare(b.sale.number));
  const loose = state.montages.filter((montage) => !montage.saleId && montage.kind && mountable(montage.kind));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Arquivos"
        title="Montagens"
        description="Área livre para montar revista, álbum, diploma e foto-tela. Não depende de contrato nem de quem vendeu."
      />
      <div className="flex flex-wrap gap-2">
        {START.map((option) => (
          <Button key={option.kind} type="button" variant="outline" onClick={() => openFresh(option.kind)}>
            {option.label}
          </Button>
        ))}
      </div>
      {jobs.length === 0 && loose.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Nenhuma montagem ainda. Comece por uma das opções acima.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {loose.map((montage) => {
            const kind = montage.kind ?? "album";
            return (
              <li key={montage.id}>
                <Link
                  href={`/montagens/${montage.id}`}
                  className="block h-full rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40"
                >
                  <span className="block font-medium">{montage.title || PRODUCTS[kind].label}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">Sem contrato</span>
                  <span className="mt-3 block text-sm">{task(kind)}</span>
                </Link>
              </li>
            );
          })}
          {jobs.map(({ sale, item }) => {
            const graduate = findGraduate(state, sale.graduateId);
            const seller = findSeller(state, sale.sellerId);
            const montage = state.montages.find((entry) => entry.itemId === item.id);
            const kept = montage ? montage.photos.length - montage.excluded.length : 0;
            const pageCount = montage?.pages.length ?? 0;
            return (
              <li key={item.id}>
                <Link
                  href={`/montagens/${item.id}`}
                  className="block h-full rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-primary/40"
                >
                  <span className="block font-medium">
                    {PRODUCTS[item.kind].label} · {graduate?.name ?? "Formando"}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {sale.number} · {seller?.name ?? "Vendedor"} · {unitLabel(graduate)}
                  </span>
                  <span className="mt-3 block text-sm">{task(item.kind)}</span>
                  {item.kind === "revista" && pageCount > 0 ? (
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {pageCount} página{pageCount > 1 ? "s" : ""}
                    </span>
                  ) : null}
                  {item.kind !== "revista" && montage && montage.photos.length > 0 ? (
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {item.kind === "foto_tela"
                        ? `${montage.photos.length} foto${montage.photos.length > 1 ? "s" : ""}`
                        : `${kept} na montagem${montage.excluded.length ? ` · ${montage.excluded.length} fora` : ""}`}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
