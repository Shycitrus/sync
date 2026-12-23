"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CalendarIcon,
  FileTextIcon,
  LayersIcon,
  LayoutDashboardIcon,
  MenuIcon,
  PenLineIcon,
  RotateCcwIcon,
  PackageIcon,
  WalletIcon,
  LifeBuoyIcon,
  ChartColumnIcon,
  SchoolIcon,
  ScrollTextIcon,
  SearchIcon,
  TagsIcon,
  UserRoundIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AuthScreen } from "@/components/auth-screen";
import { TintPicker } from "@/components/tint-picker";
import { ROLE_LABEL } from "@/lib/accounts";
import { canOpen, homeFor } from "@/lib/access";
import { STUDIO } from "@/lib/catalog";
import { todayStamp } from "@/lib/dates";
import { findGraduate } from "@/lib/lookup";
import { useStore } from "@/lib/store";
import type { Focus, Role } from "@/lib/types";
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

type Badge = "venda" | "fila" | "visitas";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboardIcon;
  badge?: Badge;
};

const NAV: NavItem[] = [
      { href: "/", label: "Painel", icon: LayoutDashboardIcon },
  { href: "/vender", label: "Vender", icon: PenLineIcon },
  { href: "/vendas", label: "Contratos", icon: FileTextIcon, badge: "venda" },
  { href: "/unidades", label: "Unidades", icon: SchoolIcon },
  { href: "/producao", label: "Produção", icon: WorkflowIcon, badge: "fila" },
  { href: "/estoque", label: "Estoque", icon: PackageIcon },
  { href: "/financeiro", label: "Financeiro", icon: WalletIcon },
  { href: "/sac", label: "SAC", icon: LifeBuoyIcon },
  { href: "/relatorios", label: "Relatórios", icon: ChartColumnIcon },
  { href: "/montagens", label: "Montagens", icon: LayersIcon },
];

function navFor(role: Role): NavItem[] {
  if (role === "admin") {
    return [
      ...NAV,
      { href: "/equipe", label: "Equipe", icon: UserRoundIcon },
      { href: "/visitas", label: "Visitas", icon: CalendarIcon, badge: "visitas" },
      { href: "/vendedores", label: "Vendedores", icon: UserRoundIcon },
      { href: "/precificacao", label: "Precificação", icon: TagsIcon },
      { href: "/clausulas", label: "Cláusulas", icon: ScrollTextIcon },
    ];
  }
  if (role === "vendedor") {
    return [
      { href: "/vender", label: "Vender", icon: PenLineIcon },
      { href: "/vendas", label: "Contratos", icon: FileTextIcon, badge: "venda" },
      { href: "/unidades", label: "Unidades", icon: SchoolIcon },
      { href: "/financeiro", label: "Financeiro", icon: WalletIcon },
      { href: "/sac", label: "SAC", icon: LifeBuoyIcon },
      { href: "/relatorios", label: "Relatórios", icon: ChartColumnIcon },
      { href: "/", label: "Painel", icon: LayoutDashboardIcon },
      { href: "/montagens", label: "Montagens", icon: LayersIcon },
      { href: "/equipe", label: "Equipe", icon: UserRoundIcon },
      { href: "/visitas", label: "Visitas", icon: CalendarIcon, badge: "visitas" },
    ];
  }
  return [
    { href: "/", label: "Painel", icon: LayoutDashboardIcon },
    { href: "/montagens", label: "Montagens", icon: LayersIcon },
    { href: "/producao", label: "Produção", icon: WorkflowIcon, badge: "fila" },
    { href: "/estoque", label: "Estoque", icon: PackageIcon },
    { href: "/sac", label: "SAC", icon: LifeBuoyIcon },
    { href: "/relatorios", label: "Relatórios", icon: ChartColumnIcon },
    { href: "/equipe", label: "Equipe", icon: UserRoundIcon },
  ];
}

function Mark() {
  return (
    // The studio mark stays on the black plate.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/luckie.png" alt="" className="h-11 w-auto" />
  );
}

function SideNav({
  pathname,
  items,
  badges,
  onNavigate,
}: {
  pathname: string;
  items: NavItem[];
  badges: { venda: number; fila: number; visitas: number };
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          const count = item.badge ? badges[item.badge] : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-2 text-sm",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70",
                )}
              >
                <Icon className="size-4" />
                <span className="flex-1">{item.label}</span>
                {count > 0 ? (
                  <span className="rounded-full bg-sidebar-primary px-1.5 text-[11px] font-medium text-sidebar-primary-foreground">
                    {count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 px-2 text-xs leading-relaxed text-sidebar-foreground/50">Sync</p>
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-4 pt-4 pb-2">
      <Mark />
      <span>
        <span className="block font-[family-name:var(--font-script)] text-3xl leading-none text-sidebar-foreground">Sync</span>
        <span className="mt-1 block text-xs text-sidebar-foreground/60">da venda ao envio</span>
      </span>
    </Link>
  );
}

function StoreFoot({ onReset }: { onReset: () => void }) {
  return (
    <div className="border-t border-sidebar-border p-3">
      <p className="px-1 text-sm font-medium">{STUDIO.trade}</p>
      <p className="px-1 text-xs text-sidebar-foreground/55">
        {STUDIO.city}/{STUDIO.state} · neste navegador
      </p>
      <div className="mt-3">
        <TintPicker />
      </div>
      <button
        type="button"
        onClick={onReset}
        className="mt-2 flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left text-xs text-sidebar-foreground/75 hover:bg-sidebar-accent"
      >
        <RotateCcwIcon className="size-3.5" />
        Limpar este navegador
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, notice, dismissNotice, setFocus, reset, viewerId, sessionKnown, logout } = useStore();
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const viewer = state?.sellers.find((person) => person.id === viewerId) ?? null;
  const nav = viewer ? navFor(viewer.role) : [];
  useEffect(() => {
    if (!viewer) return;
    if (!canOpen(viewer.role, pathname)) {
      toast.message("Essa área não está no seu acesso.");
      router.replace(homeFor(viewer.role));
    }
  }, [pathname, router, viewer]);
  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get("dropbox");
    if (flag === "ligado") toast.success("Dropbox conectado.");
    if (flag === "erro") toast.error("Não foi possível conectar o Dropbox.");
    if (flag === "indisponivel") toast.error("A conexão com o Dropbox ainda não está configurada.");
  }, [pathname]);
  const badges = useMemo(() => {
    const today = todayStamp();
    const sales = state?.sales.filter((sale) => sale.cancelled !== true && (viewer?.role !== "vendedor" || sale.sellerId === viewer.id)) ?? [];
    const items = sales.flatMap((sale) => sale.items);
    const visits =
      state?.visits.filter(
        (visit) => visit.on >= today && (viewer?.role === "admin" || visit.sellerId === viewer?.id),
      ) ?? [];
    return {
      venda: items.filter((item) => item.stage === "venda").length,
      fila: items.filter((item) => item.stage === "producao" || item.stage === "conferencia" || item.stage === "envio").length,
      visitas: visits.length,
    };
  }, [state, viewer]);

  const hits = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    if (term.length < 2) return [];
    const found: { key: string; title: string; meta: string; href: string; focus: Focus }[] = [];
    for (const graduate of state.graduates) {
      const hay = `${graduate.name} ${graduate.course} ${graduate.institution} ${graduate.className}`.toLocaleLowerCase("pt-BR");
      if (!hay.includes(term)) continue;
      found.push({
        key: graduate.id,
        title: graduate.name,
        meta: `${graduate.course} · ${graduate.institution}`,
        href:
          viewer?.role === "operador"
            ? "/relatorios"
            : `/vender?unidade=${encodeURIComponent(
                (state.units ?? []).find((unit) => unit.school === graduate.institution && unit.ceremonyOn === graduate.ceremonyOn)?.id ?? "",
              )}`,
        focus: { type: "graduate", id: graduate.id },
      });
    }
    for (const sale of state.sales) {
      if (viewer?.role === "vendedor" && sale.sellerId !== viewer.id) continue;
      if (viewer?.role === "operador") continue;
      const graduate = findGraduate(state, sale.graduateId);
      const hay = `${sale.number} ${graduate?.name ?? ""}`.toLocaleLowerCase("pt-BR");
      if (!hay.includes(term)) continue;
      found.push({
        key: sale.id,
        title: `${sale.number} · ${graduate?.name ?? "Formando"}`,
        meta: "Contrato",
        href: `/vendas/${sale.id}`,
        focus: null,
      });
    }
    for (const ticket of state.tickets ?? []) {
      const sale = state.sales.find((entry) => entry.id === ticket.saleId);
      if (viewer?.role === "vendedor" && sale?.sellerId !== viewer.id) continue;
      const graduate = findGraduate(state, ticket.graduateId);
      const hay = `${ticket.number} ${sale?.number ?? ""} ${graduate?.name ?? ""}`.toLocaleLowerCase("pt-BR");
      if (!hay.includes(term)) continue;
      found.push({
        key: ticket.id,
        title: `${ticket.number} · ${graduate?.name ?? "Formando"}`,
        meta: "Protocolo",
        href: "/sac",
        focus: null,
      });
    }
    return found.slice(0, 8);
  }, [query, state, viewer]);

  function openHit(hit: (typeof hits)[number]) {
    setFocus(hit.focus);
    setQuery("");
    router.push(hit.href);
  }

  const gated = !state || !sessionKnown || !viewer;

  return (
    <>
    {gated ? <div className="hidden">{children}</div> : null}
    {gated ? (
      state && sessionKnown && !viewer ? <AuthScreen /> : <div className="min-h-svh bg-background" />
    ) : (
    <div className="min-h-svh bg-background text-foreground">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <Brand />
        <SideNav pathname={pathname} items={nav} badges={badges} />
        <StoreFoot onReset={() => setConfirmReset(true)} />
      </aside>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="no-print w-72 bg-sidebar p-0 text-sidebar-foreground sm:max-w-xs">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Brand />
          <SideNav pathname={pathname} items={nav} badges={badges} onNavigate={() => setMenu(false)} />
          <StoreFoot
            onReset={() => {
              setMenu(false);
              setConfirmReset(true);
            }}
          />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-60 print:pl-0">
        <header className="no-print sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-2.5 sm:px-5">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menu">
              <MenuIcon />
            </Button>
            <div className="flex shrink-0 items-center gap-2">
              <span className="max-w-28 truncate text-sm sm:max-w-none">{viewer.name}</span>
              <span className="hidden text-xs text-muted-foreground sm:inline">{ROLE_LABEL[viewer.role]}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void logout()}>
                Sair
              </Button>
            </div>
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setQuery("");
                  if (event.key === "Enter" && hits[0]) openHit(hits[0]);
                }}
                placeholder="Buscar nome, contrato ou protocolo"
                aria-label="Buscar nome, contrato ou protocolo"
                className="bg-card pl-8"
              />
              {query.trim().length >= 2 ? (
                <div className="absolute top-full right-0 left-0 z-30 mt-1 overflow-hidden rounded-lg bg-popover shadow-lg ring-1 ring-foreground/10">
                  {hits.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">Nada com “{query.trim()}”.</p>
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
                            <span className="shrink-0 text-xs text-muted-foreground">{hit.meta}</span>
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
        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6">
          {canOpen(viewer.role, pathname) ? children : <div className="hidden">{children}</div>}
        </main>
      </div>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Limpar a operação deste navegador?</DialogTitle>
            <DialogDescription>
              A cópia deste navegador é apagada e a operação volta do servidor. As vendas continuam lá.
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
                toast.success("Cópia deste navegador limpa.");
              }}
            >
              <RotateCcwIcon />
              Limpar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    )}
    </>
  );
}
