import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-16">
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Essa página não existe</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        O pedido, o produto ou o atalho que você abriu não está no Prumo.
      </p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-primary">
        Voltar ao início
      </Link>
    </div>
  );
}
