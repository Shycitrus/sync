"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import {
  FileTextIcon,
  LayoutDashboardIcon,
  MenuIcon,
  PackageIcon,
  RotateCcwIcon,
  SearchIcon,
  ShoppingBagIcon,
  StoreIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { CHANNELS, QUEUE, STORE } from "@/lib/catalog";
import { isLowStock } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Focus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const NAV = [
  {
    label: "Operação",
    items: [
      { href: "/", label: "Início", icon: LayoutDashboardIcon },
      { href: "/pedidos", label: "Pedidos", icon: ShoppingBagIcon, badge: "queue" },
      { href: "/notas", label: "Notas fiscais", icon: FileTextIcon, badge: "notes" },
    ],
  },
  {
    label: "Cadastros",
    items: [
      { href: "/produtos", label: "Produtos", icon: PackageIcon, badge: "stock" },
      { href: "/clientes", label: "Clientes", icon: UsersIcon },
    ],
  },
  {
    label: "Gestão",
    items: [
      { href: "/financeiro", label: "Financeiro", icon: WalletIcon, badge: "finance" },
      { href: "/canais", label: "Canais", icon: StoreIcon },
    ],
  },
] as const;

type BadgeKey = "queue" | "notes" | "stock" | "finance";

function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 2.5v7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M12 10.2 18.2 21H5.8L12 10.2Z" fill="currentColor" />
    </svg>
  );
}

function SideNav({
  pathname,
  badges,
  onNavigate,
}: {
  pathname: string;
  badges: Record<BadgeKey, number>;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV.map((group) => (
        <div key={group.label}>
          <p className="px-2 pb-1.5 text-[11px] font-medium tracking-wider text-sidebar-foreground/45 uppercase">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              const count = "badge" in item ? badges[item.badge] : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
                      active
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {count > 0 ? (
                      <span className="ml-auto rounded-full bg-sidebar-primary px-1.5 text-[10px] font-semibold text-sidebar-primary-foreground tabular-nums">
                        {count}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, state, notice, dismissNotice, setFocus, reset } = useStore();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [query, setQuery] = useState("");

  const badges = useMemo(() => {
    if (!state) return { queue: 0, notes: 0, stock: 0, finance: 0 };
    const today = state.orders.reduce(
      (latest, order) => (order.createdOn > latest ? order.createdOn : latest),
      "0000-00-00",
    );
    const clock = new Date();
    const todayReal = `${clock.getFullYear()}-${String(clock.getMonth() + 1).padStart(2, "0")}-${String(clock.getDate()).padStart(2, "0")}`;
    const day = ready ? todayReal : today;
    return {
      queue: state.orders.filter((order) => QUEUE.includes(order.status)).length,
      notes: state.orders.filter(
        (order) => order.invoice.status === "pendente" && order.status !== "cancelado",
      ).length,
      stock: state.products.filter(isLowStock).length,
      finance:
        state.receivables.filter((item) => item.status === "aberto" && item.dueOn <= day)
          .length +
        state.payables.filter((item) => item.status === "aberto" && item.dueOn <= day)
          .length,
    };
  }, [ready, state]);

  const hits = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    if (term.length < 2) return [];
    const found: Array<{
      key: string;
      title: string;
      meta: string;
      href: string;
      focus: Focus;
    }> = [];
    const push = (hit: (typeof found)[number]) => {
      if (found.length < 8) found.push(hit);
    };
    for (const customer of state.customers) {
      const hay = `${customer.name} ${customer.city} ${customer.document}`.toLocaleLowerCase(
        "pt-BR",
      );
      if (!hay.includes(term)) continue;
      push({
        key: customer.id,
        title: customer.name,
        meta: `Cliente · ${customer.city}/${customer.state}`,
        href: "/clientes",
        focus: { type: "customer", id: customer.id },
      });
    }
    for (const product of state.products) {
      const hay = `${product.name} ${product.sku}`.toLocaleLowerCase("pt-BR");
      if (!hay.includes(term)) continue;
      push({
        key: product.id,
        title: product.name,
        meta: `Produto · ${product.sku}`,
        href: "/produtos",
        focus: { type: "product", id: product.id },
      });
    }
    for (const order of state.orders) {
      const customer = state.customers.find((item) => item.id === order.customerId);
      const hay = `${order.number} ${customer?.name ?? ""} ${CHANNELS[order.channel].label}`.toLocaleLowerCase(
        "pt-BR",
      );
      if (!hay.includes(term)) continue;
      push({
        key: order.id,
        title: `${order.number} · ${customer?.name ?? "Cliente"}`,
        meta: `Pedido · ${CHANNELS[order.channel].short}`,
        href: "/pedidos",
        focus: { type: "order", id: order.id },
      });
    }
    return found;
  }, [query, state]);

  function openHit(hit: (typeof hits)[number]) {
    setFocus(hit.focus);
    setQuery("");
    setOpen(false);
    router.push(hit.href);
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <Brand />
        <SideNav pathname={pathname} badges={badges} />
        <StoreFoot onReset={() => setConfirmReset(true)} />
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="w-72 bg-sidebar p-0 text-sidebar-foreground sm:max-w-xs"
        >
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Brand />
          <SideNav pathname={pathname} badges={badges} onNavigate={() => setOpen(false)} />
          <StoreFoot
            onReset={() => {
              setOpen(false);
              setConfirmReset(true);
            }}
          />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-2.5 sm:px-5">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Abrir menu"
            >
              <MenuIcon />
            </Button>
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setQuery("");
                  if (event.key === "Enter" && hits[0]) openHit(hits[0]);
                }}
                placeholder="Buscar pedido, produto ou cliente"
                aria-label="Buscar pedido, produto ou cliente"
                className="bg-card pl-8"
              />
              {query.trim().length >= 2 ? (
                <div className="absolute top-full right-0 left-0 z-30 mt-1 overflow-hidden rounded-lg bg-popover shadow-lg ring-1 ring-foreground/10">
                  {hits.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      Nada com “{query.trim()}”.
                    </p>
                  ) : (
                    <ul>
                      {hits.map((hit) => (
                        <li key={hit.key}>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                            onClick={() => openHit(hit)}
                          >
                            <span className="truncate font-medium">{hit.title}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {hit.meta}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </div>
          {notice ? (
            <div className="flex items-start justify-between gap-3 border-t bg-amber-50 px-4 py-2 text-sm text-amber-950">
              <p>{notice}</p>
              <button type="button" aria-label="Fechar aviso" onClick={dismissNotice}>
                <XIcon className="size-4" />
              </button>
            </div>
          ) : null}
        </header>
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      </div>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Restaurar a loja de exemplo?</DialogTitle>
            <DialogDescription>
              Pedidos, produtos e lançamentos feitos neste navegador somem. A Casa Lumina
              volta ao ponto de partida.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                reset();
                setConfirmReset(false);
                toast.success("Loja de exemplo restaurada.");
              }}
            >
              <RotateCcwIcon />
              Restaurar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-4 pt-4 pb-2">
      <span className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <Mark className="size-5" />
      </span>
      <span>
        <span className="block text-base leading-none font-semibold tracking-tight">
          Prumo
        </span>
        <span className="mt-1 block text-xs text-sidebar-foreground/60">
          gestão comercial
        </span>
      </span>
    </Link>
  );
}

function StoreFoot({ onReset }: { onReset: () => void }) {
  return (
    <div className="border-t border-sidebar-border p-3">
      <p className="px-1 text-sm font-medium">{STORE.trade}</p>
      <p className="px-1 text-xs text-sidebar-foreground/55">
        {STORE.city}/{STORE.state} · dados de exemplo
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-2 flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left text-xs text-sidebar-foreground/75 hover:bg-sidebar-accent"
      >
        <RotateCcwIcon className="size-3.5" />
        Restaurar dados de exemplo
      </button>
    </div>
  );
}
