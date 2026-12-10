import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUSES } from "@/lib/catalog";
import { formatMoney, formatPct } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

export function Money({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return <span className={cn("tabular-nums", className)}>{formatMoney(value)}</span>;
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const meta = STATUSES[status];
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-xs font-medium whitespace-nowrap",
        meta.tone,
      )}
    >
      {meta.label}
    </span>
  );
}

export function Delta({
  current,
  previous,
}: {
  current: number;
  previous: number;
}) {
  if (previous <= 0) {
    return (
      <p className="text-xs text-muted-foreground">Sem base nos 30 dias anteriores</p>
    );
  }
  const pct = ((current - previous) / previous) * 100;
  const up = pct >= 0;
  return (
    <p className={cn("text-xs font-medium", up ? "text-emerald-800" : "text-rose-800")}>
      {up ? "+" : "−"}
      {formatPct(Math.abs(pct))} sobre os 30 dias anteriores
    </p>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-xs font-medium tracking-wide text-primary uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-xl bg-card ring-1 ring-foreground/10", className)}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 className="font-medium">{title}</h2>
        {action}
      </div>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}
