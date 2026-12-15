import type { Role } from "@/lib/types";

export function homeFor(role: Role): string {
  if (role === "vendedor") return "/vender";
  if (role === "operador") return "/montagens";
  return "/";
}

export function canOpen(role: Role, pathname: string): boolean {
  if (role === "admin") return true;
  if (role === "vendedor") {
    return pathname === "/vender" || pathname.startsWith("/vendas") || pathname.startsWith("/formandos") || pathname.startsWith("/visitas");
  }
  return pathname.startsWith("/montagens") || pathname.startsWith("/producao") || pathname.startsWith("/formandos");
}
