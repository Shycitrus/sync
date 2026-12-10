"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Money, PageHeader, PageSkeleton } from "@/components/bits";
import { Choice } from "@/components/choice";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney, parseDecimal } from "@/lib/format";
import { isLowStock, suggestBuy, unitsSold } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";

export function ProductsPage() {
  const { ready, state, focus, setFocus, preset, setPreset } = useStore();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("todas");
  const [onlyLow, setOnlyLow] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const openId = focus?.type === "product" ? focus.id : pickedId;
  const lowOnly = preset?.page === "products" ? true : onlyLow;

  function toggleLow() {
    const next = !lowOnly;
    if (preset?.page === "products") setPreset(null);
    setOnlyLow(next);
  }

  function openProduct(id: string) {
    if (focus) setFocus(null);
    setPickedId(id);
  }

  function closeProduct() {
    setPickedId(null);
    if (focus?.type === "product") setFocus(null);
  }

  const categories = useMemo(() => {
    if (!state) return [];
    return [...new Set(state.products.map((product) => product.category))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
  }, [state]);

  const rows = useMemo(() => {
    if (!state) return [];
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return state.products
      .filter((product) => {
        if (lowOnly && !isLowStock(product)) return false;
        if (category !== "todas" && product.category !== category) return false;
        if (!term) return true;
        return `${product.name} ${product.sku}`.toLocaleLowerCase("pt-BR").includes(term);
      })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [category, lowOnly, query, state]);

  if (!ready || !state) return <PageSkeleton />;
  const selected = state.products.find((product) => product.id === openId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Estoque"
        title="Produtos"
        description="Saldo da Casa Lumina. Uma venda baixa daqui; um cancelamento devolve."
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon />
            Novo produto
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome ou SKU"
          aria-label="Filtrar produtos"
          className="bg-card sm:max-w-xs"
        />
        <Choice
          value={category}
          onValueChange={setCategory}
          className="sm:w-48"
          options={[
            { value: "todas", label: "Todas as categorias" },
            ...categories.map((item) => ({ value: item, label: item })),
          ]}
        />
        <Button
          variant={lowOnly ? "default" : "outline"}
          onClick={toggleLow}
        >
          Abaixo do mínimo
        </Button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum produto com esses filtros."
          body="Tire o filtro de reposição ou cadastre um item novo."
        />
      ) : (
        <div className="rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead className="text-right">Custo</TableHead>
                <TableHead className="text-right">Estoque</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((product) => (
                <TableRow
                  key={product.id}
                  className="cursor-pointer"
                  tabIndex={0}
                  onClick={() => openProduct(product.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") openProduct(product.id);
                  }}
                >
                  <TableCell>
                    <span className="block font-medium">{product.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{product.sku}</span>
                  </TableCell>
                  <TableCell>{product.category}</TableCell>
                  <TableCell className="text-right">
                    <Money value={product.price} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={product.cost} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {product.stock}
                    <span className="text-muted-foreground"> / {product.minStock}</span>
                  </TableCell>
                  <TableCell>
                    <StockTag product={product} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ProductSheet
        product={selected}
        sold={selected ? unitsSold(state, selected.id) : 0}
        onOpenChange={(open) => {
          if (!open) closeProduct();
        }}
      />
      {creating ? <ProductDialog open onOpenChange={setCreating} /> : null}
    </div>
  );
}

function StockTag({ product }: { product: Product }) {
  if (product.stock === 0) {
    return (
      <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-900">
        Zerado
      </span>
    );
  }
  if (isLowStock(product)) {
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950">
        Repor {suggestBuy(product)}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-950">
      Ok
    </span>
  );
}

function ProductSheet({
  product,
  sold,
  onOpenChange,
}: {
  product: Product | null;
  sold: number;
  onOpenChange: (open: boolean) => void;
}) {
  const formKey = product
    ? `${product.id}:${product.stock}:${product.price}:${product.cost}:${product.minStock}`
    : "vazio";

  return (
    <Sheet open={Boolean(product)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {product ? (
          <ProductEditor key={formKey} product={product} sold={sold} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ProductEditor({ product, sold }: { product: Product; sold: number }) {
  const { adjustStock, updateProduct } = useStore();
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState(String(product.price).replace(".", ","));
  const [cost, setCost] = useState(String(product.cost).replace(".", ","));
  const [minStock, setMinStock] = useState(String(product.minStock));

  return (
    <>
      <SheetHeader className="pr-8">
        <SheetTitle>{product.name}</SheetTitle>
        <SheetDescription>
          {product.sku} · {product.category}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4 pb-6">
        <div>
          <p className="text-3xl font-semibold tabular-nums">{product.stock}</p>
          <p className="text-sm text-muted-foreground">
            em estoque · mínimo {product.minStock} · {sold} vendidas nesta operação
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            inputMode="numeric"
            aria-label="Quantidade do movimento"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
          />
          <Button
            variant="outline"
            onClick={() => {
              const result = adjustStock(product.id, Number(qty));
              if (!result.ok) toast.error(result.message);
              else toast.success(`${result.name} agora tem ${result.stock} em estoque.`);
            }}
          >
            Entrada
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const result = adjustStock(product.id, -Number(qty));
              if (!result.ok) toast.error(result.message);
              else toast.success(`${result.name} agora tem ${result.stock} em estoque.`);
            }}
          >
            Saída
          </Button>
        </div>
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Preço de venda</span>
            <Input value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Custo</span>
            <Input value={cost} onChange={(event) => setCost(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Estoque mínimo</span>
            <Input
              inputMode="numeric"
              value={minStock}
              onChange={(event) => setMinStock(event.target.value)}
            />
          </label>
          <Button
            onClick={() => {
              const nextPrice = parseDecimal(price);
              const nextCost = parseDecimal(cost);
              const nextMin = Number(minStock);
              if (nextPrice === null || nextCost === null) {
                toast.error("Use números no preço e no custo.");
                return;
              }
              const result = updateProduct(product.id, {
                price: nextPrice,
                cost: nextCost,
                minStock: nextMin,
              });
              if (!result.ok) toast.error(result.message);
              else toast.success(`Preço de ${result.name} atualizado.`);
            }}
          >
            Salvar preço e mínimo
          </Button>
          <p className="text-xs text-muted-foreground">
            Margem de tabela, antes da taxa do canal: {formatMoney(product.price - product.cost)}.
          </p>
        </div>
      </div>
    </>
  );
}

function ProductDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { createProduct } = useStore();
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("Decoração");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [stock, setStock] = useState("0");
  const [minStock, setMinStock] = useState("2");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo produto</DialogTitle>
          <DialogDescription>Entra no estoque da Casa Lumina neste navegador.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Nome" value={name} onChange={(event) => setName(event.target.value)} aria-label="Nome" />
          <Input placeholder="SKU" value={sku} onChange={(event) => setSku(event.target.value)} aria-label="SKU" />
          <Input placeholder="Categoria" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Categoria" />
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Preço" value={price} onChange={(event) => setPrice(event.target.value)} aria-label="Preço" />
            <Input placeholder="Custo" value={cost} onChange={(event) => setCost(event.target.value)} aria-label="Custo" />
            <Input placeholder="Estoque" value={stock} onChange={(event) => setStock(event.target.value)} aria-label="Estoque" />
            <Input placeholder="Mínimo" value={minStock} onChange={(event) => setMinStock(event.target.value)} aria-label="Estoque mínimo" />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              const nextPrice = parseDecimal(price);
              const nextCost = parseDecimal(cost);
              if (nextPrice === null || nextCost === null) {
                setError("Preço e custo precisam ser números.");
                return;
              }
              const result = createProduct({
                name,
                sku,
                category,
                price: nextPrice,
                cost: nextCost,
                stock: Number(stock),
                minStock: Number(minStock),
              });
              if (!result.ok) {
                setError(result.message);
                return;
              }
              toast.success(`${result.name} entrou no catálogo.`);
              onOpenChange(false);
            }}
          >
            Cadastrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
