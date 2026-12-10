import type { Channel, OrderStatus, Payment } from "@/lib/types";

export const STORE = {
  trade: "Casa Lumina",
  legal: "Lumina Casa e Decoração LTDA",
  document: "00.000.000/0001-91",
  city: "São Paulo",
  state: "SP",
};

export const CHANNELS: Record<
  Channel,
  { label: string; short: string; fee: number; dot: string }
> = {
  mercado_livre: {
    label: "Mercado Livre",
    short: "ML",
    fee: 0.16,
    dot: "bg-amber-400",
  },
  shopee: {
    label: "Shopee",
    short: "Shopee",
    fee: 0.14,
    dot: "bg-orange-500",
  },
  magalu: {
    label: "Magalu",
    short: "Magalu",
    fee: 0.16,
    dot: "bg-sky-500",
  },
  loja: {
    label: "Loja virtual",
    short: "Loja",
    fee: 0.0399,
    dot: "bg-emerald-600",
  },
  whatsapp: {
    label: "WhatsApp",
    short: "WhatsApp",
    fee: 0,
    dot: "bg-lime-500",
  },
};

export const CHANNEL_ORDER: Channel[] = [
  "mercado_livre",
  "shopee",
  "magalu",
  "loja",
  "whatsapp",
];

export const PAYMENTS: { id: Payment; label: string; dueIn: number }[] = [
  { id: "pix", label: "Pix", dueIn: 0 },
  { id: "cartao", label: "Cartão de crédito", dueIn: 30 },
  { id: "boleto", label: "Boleto", dueIn: 3 },
  { id: "mercado_pago", label: "Mercado Pago", dueIn: 14 },
];

export const STATUSES: Record<
  OrderStatus,
  { label: string; tone: string; next: OrderStatus | null; action: string | null }
> = {
  aberto: {
    label: "Em aberto",
    tone: "bg-amber-100 text-amber-950",
    next: "aprovado",
    action: "Aprovar pedido",
  },
  aprovado: {
    label: "Aprovado",
    tone: "bg-sky-100 text-sky-950",
    next: "separacao",
    action: "Enviar para separação",
  },
  separacao: {
    label: "Em separação",
    tone: "bg-violet-100 text-violet-950",
    next: "enviado",
    action: "Marcar como enviado",
  },
  enviado: {
    label: "Enviado",
    tone: "bg-blue-100 text-blue-950",
    next: "entregue",
    action: "Marcar como entregue",
  },
  entregue: {
    label: "Entregue",
    tone: "bg-emerald-100 text-emerald-950",
    next: null,
    action: null,
  },
  cancelado: {
    label: "Cancelado",
    tone: "bg-stone-200 text-stone-600",
    next: null,
    action: null,
  },
};

export const STATUS_FLOW: OrderStatus[] = [
  "aberto",
  "aprovado",
  "separacao",
  "enviado",
  "entregue",
];

export function paymentLabel(payment: Payment): string {
  return PAYMENTS.find((item) => item.id === payment)?.label ?? payment;
}

export function feeLabel(fee: number): string {
  return `${(fee * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: fee > 0 && fee < 0.1 ? 2 : 0,
    maximumFractionDigits: 2,
  })}%`;
}

export const QUEUE: OrderStatus[] = ["aberto", "aprovado", "separacao"];
