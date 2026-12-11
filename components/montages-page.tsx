"use client";

import Link from "next/link";
import { PageHeader, Pending } from "@/components/bits";
import { PRODUCTS } from "@/lib/catalog";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { ItemKind } from "@/lib/types";

function mountable(kind: ItemKind): boolean {
  return kind === "album" || kind === "album_estojo" || kind === "revista" || kind === "foto_tela";
}

function task(kind: ItemKind): string {
  if (kind === "foto_tela") return "Foto para 30×40 ou 40×30, por recorte ou escala";
  if (kind === "revista") return "Capa, texto e fotos, página a página";
  return "Booklet saddle stitch e exclusão de foto";
}

export function MontagesPage() {
  const { ready, state, viewerId } = useStore();
  if (!ready || !state) return <Pending />;
  const viewer = state.sellers.find((person) => person.id === viewerId) ?? null;
  const jobs = state.sales
    .filter((sale) => viewer?.role === "admin" || sale.sellerId === viewer?.id)
    .flatMap((sale) => sale.items.filter((item) => mountable(item.kind)).map((item) => ({ sale, item })))
    .sort((a, b) => a.sale.number.localeCompare(b.sale.number));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Depois da venda"
        title="Montagens"
        description="O vendedor monta o arquivo quando quiser. Álbum e álbum com estojo saem em booklet saddle stitch, e dá para excluir foto. A revista é escrita página a página. A foto-tela se adapta para 30×40 ou 40×30."
      />
      {jobs.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Nenhum álbum, revista ou foto-tela para montar.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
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
                    {sale.number} · {seller?.name ?? "Vendedor"}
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
