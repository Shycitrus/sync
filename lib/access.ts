import type { Role } from "@/lib/types";

export function homeFor(role: Role): string {
  if (role === "vendedor") return "/vender";
  if (role === "operador") return "/montagens";
  return "/";
}

export function canOpen(role: Role, pathname: string): boolean {
  if (role === "admin") return true;
  if (role === "vendedor") {
    return (
      pathname === "/" ||
      pathname === "/vender" ||
      pathname.startsWith("/vendas") ||
      pathname.startsWith("/visitas") ||
      pathname.startsWith("/montagens") ||
      pathname.startsWith("/equipe") ||
      pathname.startsWith("/unidades") ||
      pathname.startsWith("/financeiro") ||
      pathname.startsWith("/sac") ||
      pathname.startsWith("/relatorios")
    );
  }
  return (
    pathname === "/" ||
    pathname.startsWith("/montagens") ||
    pathname.startsWith("/producao") ||
    pathname.startsWith("/estoque") ||
    pathname.startsWith("/sac") ||
    pathname.startsWith("/relatorios") ||
    pathname.startsWith("/equipe")
  );
}
