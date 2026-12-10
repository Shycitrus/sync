export type Channel =
  | "mercado_livre"
  | "shopee"
  | "magalu"
  | "loja"
  | "whatsapp";

export type Payment = "pix" | "cartao" | "boleto" | "mercado_pago";

export type OrderStatus =
  | "aberto"
  | "aprovado"
  | "separacao"
  | "enviado"
  | "entregue"
  | "cancelado";

export type InvoiceStatus = "pendente" | "autorizada" | "cancelada";

export type Product = {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
};

export type Customer = {
  id: string;
  name: string;
  kind: "pf" | "pj";
  document: string;
  email: string;
  phone: string;
  city: string;
  state: string;
};

export type OrderItem = {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  price: number;
  cost: number;
};

export type Order = {
  id: string;
  number: string;
  customerId: string;
  channel: Channel;
  status: OrderStatus;
  payment: Payment;
  createdOn: string;
  items: OrderItem[];
  shipping: number;
  tracking: string;
  invoice: {
    status: InvoiceStatus;
    number: string | null;
    issuedOn: string | null;
  };
};

export type Receivable = {
  id: string;
  orderId: string | null;
  customerId: string | null;
  description: string;
  amount: number;
  dueOn: string;
  status: "aberto" | "recebido" | "cancelado";
  payment: Payment;
  settledOn: string | null;
};

export type Payable = {
  id: string;
  description: string;
  supplier: string;
  category: string;
  amount: number;
  dueOn: string;
  status: "aberto" | "pago";
  settledOn: string | null;
};

export type State = {
  products: Product[];
  customers: Customer[];
  orders: Order[];
  receivables: Receivable[];
  payables: Payable[];
};

export type Ok<T extends object> = { ok: true } & T;
export type Err = { ok: false; message: string };
export type Result<T extends object> = Ok<T> | Err;

export type NewOrderInput = {
  customerId: string;
  channel: Channel;
  payment: Payment;
  shipping: number;
  lines: { productId: string; qty: number }[];
};

export type NewProductInput = {
  sku: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
};

export type NewCustomerInput = {
  name: string;
  kind: "pf" | "pj";
  document: string;
  email: string;
  phone: string;
  city: string;
  state: string;
};

export type NewPayableInput = {
  description: string;
  supplier: string;
  category: string;
  amount: number;
  dueOn: string;
};

export type Focus =
  | { type: "order"; id: string }
  | { type: "product"; id: string }
  | { type: "customer"; id: string };

export type Preset =
  | { page: "orders"; filter: "fila" }
  | { page: "products"; filter: "baixo" }
  | { page: "finance"; filter: "vencidos" };
