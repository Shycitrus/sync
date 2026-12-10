import { addDays } from "@/lib/dates";
import type {
  Channel,
  Customer,
  Order,
  OrderStatus,
  Payable,
  Payment,
  Product,
  Receivable,
  State,
} from "@/lib/types";

const PRODUCTS: Omit<Product, "id">[] = [
  {
    sku: "ILU-LUNA",
    name: "Luminária de mesa Luna",
    category: "Iluminação",
    price: 289,
    cost: 112,
    stock: 14,
    minStock: 6,
  },
  {
    sku: "CAM-LINHO-C",
    name: "Jogo de cama linho areia casal",
    category: "Cama",
    price: 459,
    cost: 198,
    stock: 4,
    minStock: 5,
  },
  {
    sku: "VAS-TERRA-M",
    name: "Vaso cerâmica terracota M",
    category: "Decoração",
    price: 128,
    cost: 41,
    stock: 22,
    minStock: 8,
  },
  {
    sku: "DIF-FIGO",
    name: "Difusor figo e cedro 200 ml",
    category: "Aromas",
    price: 89,
    cost: 27,
    stock: 3,
    minStock: 8,
  },
  {
    sku: "CAD-PALHA",
    name: "Cadeira tramada de palha",
    category: "Móveis",
    price: 890,
    cost: 410,
    stock: 6,
    minStock: 2,
  },
  {
    sku: "ESP-CARV-60",
    name: "Espelho redondo carvalho 60 cm",
    category: "Decoração",
    price: 349,
    cost: 142,
    stock: 2,
    minStock: 3,
  },
  {
    sku: "MAN-TRICOT",
    name: "Manta tricot off-white",
    category: "Têxtil",
    price: 219,
    cost: 78,
    stock: 11,
    minStock: 4,
  },
  {
    sku: "POR-LATAO",
    name: "Porta-velas latão escovado",
    category: "Decoração",
    price: 76,
    cost: 24,
    stock: 18,
    minStock: 6,
  },
  {
    sku: "ABA-LINHO",
    name: "Abajur linho cru",
    category: "Iluminação",
    price: 245,
    cost: 96,
    stock: 0,
    minStock: 4,
  },
  {
    sku: "BAN-DEMOL",
    name: "Bandeja madeira de demolição",
    category: "Decoração",
    price: 168,
    cost: 62,
    stock: 9,
    minStock: 4,
  },
];

const CUSTOMERS: Omit<Customer, "id">[] = [
  {
    name: "Marina Duarte",
    kind: "pf",
    document: "000.000.000-01",
    email: "marina.duarte@email.example",
    phone: "(11) 90000-0001",
    city: "São Paulo",
    state: "SP",
  },
  {
    name: "Helena Vasconcelos",
    kind: "pf",
    document: "000.000.000-02",
    email: "helena.vasconcelos@email.example",
    phone: "(19) 90000-0002",
    city: "Campinas",
    state: "SP",
  },
  {
    name: "Ateliê Norte LTDA",
    kind: "pj",
    document: "00.000.000/0002-00",
    email: "compras@atelienorte.example",
    phone: "(41) 90000-0003",
    city: "Curitiba",
    state: "PR",
  },
  {
    name: "Ricardo Pimentel",
    kind: "pf",
    document: "000.000.000-04",
    email: "ricardo.pimentel@email.example",
    phone: "(31) 90000-0004",
    city: "Belo Horizonte",
    state: "MG",
  },
  {
    name: "Clara Nogueira",
    kind: "pf",
    document: "000.000.000-05",
    email: "clara.nogueira@email.example",
    phone: "(48) 90000-0005",
    city: "Florianópolis",
    state: "SC",
  },
  {
    name: "Casa do Vale ME",
    kind: "pj",
    document: "00.000.000/0003-00",
    email: "financeiro@casadovale.example",
    phone: "(21) 90000-0006",
    city: "Niterói",
    state: "RJ",
  },
  {
    name: "João Batista Lima",
    kind: "pf",
    document: "000.000.000-07",
    email: "joao.lima@email.example",
    phone: "(81) 90000-0007",
    city: "Recife",
    state: "PE",
  },
  {
    name: "Estúdio Leme",
    kind: "pj",
    document: "00.000.000/0004-00",
    email: "estudio@leme.example",
    phone: "(51) 90000-0008",
    city: "Porto Alegre",
    state: "RS",
  },
];

type Draft = {
  day: number;
  customer: number;
  channel: Channel;
  status: OrderStatus;
  payment: Payment;
  lines: Array<[number, number]>;
  shipping: number;
  due: number;
  received: boolean;
  tracking?: string;
};

const DRAFTS: Draft[] = [
  {
    day: 0,
    customer: 0,
    channel: "mercado_livre",
    status: "aprovado",
    payment: "pix",
    lines: [
      [0, 1],
      [3, 1],
    ],
    shipping: 24.9,
    due: 0,
    received: false,
  },
  {
    day: 0,
    customer: 3,
    channel: "loja",
    status: "aberto",
    payment: "boleto",
    lines: [[4, 1]],
    shipping: 0,
    due: 3,
    received: false,
  },
  {
    day: -1,
    customer: 1,
    channel: "shopee",
    status: "separacao",
    payment: "cartao",
    lines: [
      [6, 1],
      [7, 2],
    ],
    shipping: 19.9,
    due: 13,
    received: false,
  },
  {
    day: -1,
    customer: 4,
    channel: "mercado_livre",
    status: "enviado",
    payment: "pix",
    lines: [[2, 2]],
    shipping: 31.5,
    due: 12,
    received: false,
    tracking: "BR459183726CL",
  },
  {
    day: -2,
    customer: 6,
    channel: "whatsapp",
    status: "entregue",
    payment: "pix",
    lines: [[5, 1]],
    shipping: 0,
    due: -2,
    received: true,
  },
  {
    day: -2,
    customer: 2,
    channel: "magalu",
    status: "entregue",
    payment: "boleto",
    lines: [
      [1, 2],
      [6, 1],
    ],
    shipping: 46,
    due: -2,
    received: true,
  },
  {
    day: -3,
    customer: 5,
    channel: "loja",
    status: "entregue",
    payment: "cartao",
    lines: [
      [4, 1],
      [0, 1],
    ],
    shipping: 55,
    due: -3,
    received: true,
  },
  {
    day: -4,
    customer: 0,
    channel: "mercado_livre",
    status: "entregue",
    payment: "pix",
    lines: [
      [9, 1],
      [2, 1],
    ],
    shipping: 22.4,
    due: -4,
    received: true,
  },
  {
    day: -4,
    customer: 1,
    channel: "loja",
    status: "entregue",
    payment: "pix",
    lines: [[3, 2]],
    shipping: 18,
    due: -4,
    received: true,
  },
  {
    day: -5,
    customer: 3,
    channel: "magalu",
    status: "entregue",
    payment: "cartao",
    lines: [[1, 1]],
    shipping: 39.9,
    due: -5,
    received: true,
  },
  {
    day: -6,
    customer: 4,
    channel: "shopee",
    status: "entregue",
    payment: "pix",
    lines: [[6, 2]],
    shipping: 21,
    due: -6,
    received: true,
  },
  {
    day: -6,
    customer: 6,
    channel: "mercado_livre",
    status: "entregue",
    payment: "pix",
    lines: [
      [0, 1],
      [7, 1],
    ],
    shipping: 27.8,
    due: -6,
    received: true,
  },
  {
    day: -7,
    customer: 5,
    channel: "shopee",
    status: "entregue",
    payment: "boleto",
    lines: [[5, 1]],
    shipping: 34,
    due: -1,
    received: false,
  },
  {
    day: -8,
    customer: 7,
    channel: "mercado_livre",
    status: "entregue",
    payment: "pix",
    lines: [[4, 1]],
    shipping: 62,
    due: -8,
    received: true,
  },
  {
    day: -8,
    customer: 0,
    channel: "loja",
    status: "entregue",
    payment: "cartao",
    lines: [
      [6, 1],
      [9, 1],
    ],
    shipping: 0,
    due: -8,
    received: true,
  },
  {
    day: -9,
    customer: 1,
    channel: "mercado_livre",
    status: "entregue",
    payment: "pix",
    lines: [[2, 3]],
    shipping: 29,
    due: -9,
    received: true,
  },
  {
    day: -32,
    customer: 3,
    channel: "shopee",
    status: "cancelado",
    payment: "pix",
    lines: [[4, 1]],
    shipping: 48,
    due: -32,
    received: false,
  },
  {
    day: -33,
    customer: 4,
    channel: "magalu",
    status: "entregue",
    payment: "cartao",
    lines: [
      [1, 1],
      [3, 1],
    ],
    shipping: 41,
    due: -33,
    received: true,
  },
  {
    day: -35,
    customer: 2,
    channel: "mercado_livre",
    status: "entregue",
    payment: "boleto",
    lines: [
      [5, 1],
      [2, 1],
    ],
    shipping: 36.5,
    due: -3,
    received: false,
  },
  {
    day: -36,
    customer: 6,
    channel: "whatsapp",
    status: "entregue",
    payment: "pix",
    lines: [[7, 3]],
    shipping: 0,
    due: -36,
    received: true,
  },
  {
    day: -38,
    customer: 7,
    channel: "shopee",
    status: "entregue",
    payment: "pix",
    lines: [
      [0, 1],
      [6, 1],
    ],
    shipping: 26,
    due: -38,
    received: true,
  },
  {
    day: -40,
    customer: 0,
    channel: "magalu",
    status: "entregue",
    payment: "cartao",
    lines: [[9, 2]],
    shipping: 33,
    due: -40,
    received: true,
  },
  {
    day: -42,
    customer: 1,
    channel: "loja",
    status: "entregue",
    payment: "pix",
    lines: [[1, 1]],
    shipping: 0,
    due: -42,
    received: true,
  },
  {
    day: -45,
    customer: 5,
    channel: "mercado_livre",
    status: "entregue",
    payment: "pix",
    lines: [
      [3, 1],
      [7, 2],
    ],
    shipping: 23.7,
    due: -45,
    received: true,
  },
];

const PAYABLES: Array<
  Omit<Payable, "id" | "dueOn" | "settledOn"> & { due: number }
> = [
  {
    description: "Aluguel do galpão",
    supplier: "Imobiliária Vila Romana",
    category: "Ocupação",
    amount: 4200,
    due: 5,
    status: "aberto",
  },
  {
    description: "Reposição de cerâmica",
    supplier: "Cerâmica Serra",
    category: "Fornecedores",
    amount: 1860,
    due: -2,
    status: "aberto",
  },
  {
    description: "Anúncios no Mercado Livre",
    supplier: "Mercado Livre",
    category: "Marketing",
    amount: 640,
    due: 1,
    status: "aberto",
  },
  {
    description: "Caixas e papel seda",
    supplier: "Kraftbox Embalagens",
    category: "Embalagem",
    amount: 380,
    due: 8,
    status: "aberto",
  },
  {
    description: "Energia do galpão",
    supplier: "Concessionária local",
    category: "Ocupação",
    amount: 512,
    due: -12,
    status: "pago",
  },
  {
    description: "Honorários contábeis",
    supplier: "Escritório Leme",
    category: "Serviços",
    amount: 890,
    due: 12,
    status: "aberto",
  },
  {
    description: "Fatura de fretes",
    supplier: "Correios",
    category: "Logística",
    amount: 1274,
    due: 0,
    status: "aberto",
  },
];

export function createSeed(today: string): State {
  const products: Product[] = PRODUCTS.map((product, index) => ({
    ...product,
    id: `p${index + 1}`,
  }));
  const customers: Customer[] = CUSTOMERS.map((customer, index) => ({
    ...customer,
    id: `c${index + 1}`,
  }));

  const orders: Order[] = [];
  const receivables: Receivable[] = [];
  let invoiceSeq = 59120;

  DRAFTS.forEach((draft, index) => {
    const id = `o${index + 1}`;
    const number = `PV-${10520 + index}`;
    const createdOn = addDays(today, draft.day);
    const items = draft.lines.map(([productIndex, qty]) => {
      const product = products[productIndex];
      return {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        qty,
        price: product.price,
        cost: product.cost,
      };
    });

    let invoiceNumber: string | null = null;
    let issuedOn: string | null = null;
    let invoiceStatus: Order["invoice"]["status"];
    if (draft.status === "cancelado") {
      invoiceStatus = "cancelada";
    } else if (
      draft.status === "aberto" ||
      draft.status === "aprovado" ||
      draft.status === "separacao"
    ) {
      invoiceStatus = "pendente";
    } else {
      invoiceSeq += 1;
      invoiceStatus = "autorizada";
      invoiceNumber = String(invoiceSeq);
      issuedOn = createdOn;
    }

    orders.push({
      id,
      number,
      customerId: customers[draft.customer].id,
      channel: draft.channel,
      status: draft.status,
      payment: draft.payment,
      createdOn,
      items,
      shipping: draft.shipping,
      tracking: draft.tracking ?? "",
      invoice: { status: invoiceStatus, number: invoiceNumber, issuedOn },
    });

    if (draft.status !== "cancelado") {
      const dueOn = addDays(today, draft.due);
      receivables.push({
        id: `r${index + 1}`,
        orderId: id,
        customerId: customers[draft.customer].id,
        description: `Pedido ${number}`,
        amount: 0,
        dueOn,
        status: draft.received ? "recebido" : "aberto",
        payment: draft.payment,
        settledOn: draft.received ? dueOn : null,
      });
    }
  });

  const withTotals = receivables.map((receivable) => {
    const order = orders.find((item) => item.id === receivable.orderId);
    const amount = order
      ? order.items.reduce((sum, item) => sum + item.price * item.qty, 0) +
        order.shipping
      : 0;
    return { ...receivable, amount: Math.round(amount * 100) / 100 };
  });

  const payables: Payable[] = PAYABLES.map((payable, index) => {
    const dueOn = addDays(today, payable.due);
    return {
      id: `b${index + 1}`,
      description: payable.description,
      supplier: payable.supplier,
      category: payable.category,
      amount: payable.amount,
      dueOn,
      status: payable.status,
      settledOn: payable.status === "pago" ? dueOn : null,
    };
  });

  return {
    products,
    customers,
    orders,
    receivables: withTotals,
    payables,
  };
}
