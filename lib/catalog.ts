import type { ItemKind, Payment, Stage } from "@/lib/types";

export const STUDIO = {
  trade: "Prumo Formaturas",
  legal: "Prumo Formaturas LTDA",
  document: "00.000.000/0001-91",
  city: "São Paulo",
  state: "SP",
  phone: "(11) 3456-7890",
  email: "contato@prumoformaturas.example",
};

export const PRODUCTS: Record<
  ItemKind,
  { label: string; code: string; slug: string; price: number; blurb: string }
> = {
  album: {
    label: "Álbum",
    code: "ALB",
    slug: "album",
    price: 890,
    blurb: "Álbum impresso da formatura",
  },
  diploma: {
    label: "Diploma",
    code: "DIP",
    slug: "diploma",
    price: 180,
    blurb: "Capa e lâmina do diploma",
  },
  foto_tela: {
    label: "Foto-tela",
    code: "TEL",
    slug: "foto-tela",
    price: 320,
    blurb: "Foto impressa em tela",
  },
  revista: {
    label: "Revista",
    code: "REV",
    slug: "revista",
    price: 240,
    blurb: "Revista da turma",
  },
  album_estojo: {
    label: "Álbum com estojo",
    code: "EST",
    slug: "album-com-estojo",
    price: 1190,
    blurb: "Álbum dentro do estojo",
  },
};

export const PRODUCT_ORDER: ItemKind[] = [
  "album",
  "diploma",
  "foto_tela",
  "revista",
  "album_estojo",
];

export const STAGES: Record<
  Stage,
  { label: string; hint: string; tone: string; advance: string }
> = {
  venda: {
    label: "Venda",
    hint: "Contrato fechado na visita",
    tone: "bg-amber-100 text-amber-950",
    advance: "Enviar para produção",
  },
  producao: {
    label: "Produção",
    hint: "Material em produção",
    tone: "bg-sky-100 text-sky-950",
    advance: "Enviar para conferência",
  },
  conferencia: {
    label: "Conferência",
    hint: "Revisão antes do envio",
    tone: "bg-violet-100 text-violet-950",
    advance: "Aprovar e enviar",
  },
  envio: {
    label: "Envio",
    hint: "A caminho do formando",
    tone: "bg-emerald-100 text-emerald-950",
    advance: "Marcar como entregue",
  },
  entregue: {
    label: "Entregue",
    hint: "Chegou ao formando",
    tone: "bg-stone-200 text-stone-700",
    advance: "",
  },
};

export const STAGE_ORDER: Stage[] = [
  "venda",
  "producao",
  "conferencia",
  "envio",
  "entregue",
];

export const BOARD_STAGES: Stage[] = ["venda", "producao", "conferencia", "envio"];

export const PAYMENTS: Record<Payment, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao: "Cartão",
  boleto: "Boleto",
};

export const CLAUSES = [
  "O objeto deste contrato são os itens da tabela, feitos para a formatura do contratante.",
  "As fotos e as artes chegam por um link do Dropbox compartilhado com qualquer pessoa. O item só entra em produção com esse arquivo. O ZIP da ordem de serviço reúne este contrato e os arquivos de cada item.",
  "Depois da produção, o item passa por conferência. Se algo for recusado, volta para produção e não segue para envio.",
  "O envio acontece depois da conferência, até a data combinada, para o endereço da visita ou outro que o contratante informar.",
];

export function isItemKind(value: string): value is ItemKind {
  return value in PRODUCTS;
}

export function isStage(value: string): value is Stage {
  return value in STAGES;
}

export function isPayment(value: string): value is Payment {
  return value in PAYMENTS;
}

export function nextStage(stage: Stage): Stage | null {
  const index = STAGE_ORDER.indexOf(stage);
  return STAGE_ORDER[index + 1] ?? null;
}

export function osNumber(saleNumber: string, kind: ItemKind): string {
  return `${saleNumber}-${PRODUCTS[kind].code}`;
}

export function paymentPhrase(payment: Payment, installments: number): string {
  const label = PAYMENTS[payment];
  if (payment === "pix" || payment === "dinheiro" || installments <= 1) {
    return `${label} à vista`;
  }
  return `${label} em ${installments}x`;
}
