"use client";

import Link from "next/link";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { addDays, todayStamp } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { findGraduate, findSeller } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { Visit } from "@/lib/types";

export function whenLabel(on: string, today: string): string {
  if (on === today) return "Hoje";
  if (on === addDays(today, 1)) return "Amanhã";
  return formatDay(on);
}

export function VisitList({
  visits,
  showSeller,
  canSell,
  canCancel,
  empty,
}: {
  visits: Visit[];
  showSeller: boolean;
  canSell: boolean;
  canCancel: boolean;
  empty: string;
}) {
  const { state, cancelVisit } = useStore();
  const today = todayStamp();
  if (!state) return null;
  if (visits.length === 0) {
    return <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">{empty}</p>;
  }
  const ordered = [...visits].sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  const dates = [...new Set(ordered.map((visit) => visit.on))];
  return (
    <div className="space-y-5">
      {dates.map((date) => (
        <section key={date}>
          <h2 className="text-sm font-medium">{whenLabel(date, today)}</h2>
          <ul className="mt-2 space-y-2">
            {ordered
              .filter((visit) => visit.on === date)
              .map((visit) => {
                const graduate = findGraduate(state, visit.graduateId);
                const seller = findSeller(state, visit.sellerId);
                return (
                  <li key={visit.id} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{visit.name || graduate?.name || "Formando"}</p>
                        {graduate ? (
                          <p className="text-sm text-muted-foreground">
                            {graduate.course} · {graduate.institution}
                          </p>
                        ) : null}
                        {showSeller ? (
                          <p className="text-sm text-muted-foreground">Vendedor {seller?.name ?? "—"}</p>
                        ) : null}
                        <p className="text-sm text-muted-foreground">{graduate?.address}</p>
                        {visit.note ? <p className="mt-1 text-sm">{visit.note}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {canSell && graduate ? (
                          <Link
                            href={`/vender?formando=${graduate.id}`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Registrar venda
                          </Link>
                        ) : null}
                        {canCancel ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const result = cancelVisit(visit.id);
                              if (!result.ok) toast.error(result.message);
                              else toast.success(result.message);
                            }}
                          >
                            Desmarcar
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
