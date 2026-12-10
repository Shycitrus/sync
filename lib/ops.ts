import { PAYMENTS, STATUSES } from "@/lib/catalog";
import { addDays } from "@/lib/dates";
import { roundMoney } from "@/lib/format";
import { orderTotal } from "@/lib/money";
import type {
  NewCustomerInput,
  NewOrderInput,
  NewPayableInput,
  NewProductInput,
  OrderStatus,
  Result,
  State,
} from "@/lib/types";

function nid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function nextOrderNumber(state: State): string {
  const numbers = state.orders.map((order) =>
    Number(order.number.replace(/\D/g, "")),
  );
  const max = numbers.length ? Math.max(...numbers) : 10520;
  return `PV-${max + 1}`;
}

function nextInvoiceNumber(state: State): string {
  const numbers = state.orders
    .map((order) => order.invoice.number)
    .filter((value): value is string => Boolean(value))
    .map(Number)
    .filter((value) => Number.isFinite(value));
  const max = numbers.length ? Math.max(...numbers) : 59120;
  return String(max + 1);
}

export function placeOrder(
  state: State,
  input: NewOrderInput,
  today: string,
): { state: State; result: Result<{ id: string; number: string }> } {
  const customer = state.customers.find((item) => item.id === input.customerId);
  if (!customer) {
    return { state, result: { ok: false, message: "Escolha um cliente." } };
  }
  if (!Number.isFinite(input.shipping) || input.shipping < 0) {
    return { state, result: { ok: false, message: "Informe um frete válido." } };
  }
  if (input.lines.length === 0) {
    return {
      state,
      result: { ok: false, message: "Inclua pelo menos um produto." },
    };
  }

  const merged = new Map<string, number>();
  for (const line of input.lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1) {
      return {
        state,
        result: { ok: false, message: "A quantidade precisa ser um inteiro maior que zero." },
      };
    }
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.qty);
  }

  const items = [];
  for (const [productId, qty] of merged) {
    const product = state.products.find((item) => item.id === productId);
    if (!product) {
      return { state, result: { ok: false, message: "Produto não encontrado." } };
    }
    if (qty > product.stock) {
      return {
        state,
        result: {
          ok: false,
          message: `Estoque insuficiente de ${product.name}. Disponível: ${product.stock}.`,
        },
      };
    }
    items.push({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      qty,
      price: product.price,
      cost: product.cost,
    });
  }

  const id = nid("o");
  const number = nextOrderNumber(state);
  const status: OrderStatus = input.payment === "boleto" ? "aberto" : "aprovado";
  const dueIn = PAYMENTS.find((item) => item.id === input.payment)?.dueIn ?? 0;
  const order = {
    id,
    number,
    customerId: customer.id,
    channel: input.channel,
    status,
    payment: input.payment,
    createdOn: today,
    items,
    shipping: roundMoney(input.shipping),
    tracking: "",
    invoice: { status: "pendente" as const, number: null, issuedOn: null },
  };

  return {
    state: {
      ...state,
      products: state.products.map((product) => {
        const qty = merged.get(product.id);
        return qty ? { ...product, stock: product.stock - qty } : product;
      }),
      orders: [order, ...state.orders],
      receivables: [
        {
          id: nid("r"),
          orderId: id,
          customerId: customer.id,
          description: `Pedido ${number}`,
          amount: orderTotal(order),
          dueOn: addDays(today, dueIn),
          status: "aberto",
          payment: input.payment,
          settledOn: null,
        },
        ...state.receivables,
      ],
    },
    result: { ok: true, id, number },
  };
}

export function advanceOrder(
  state: State,
  orderId: string,
  tracking = "",
): {
  state: State;
  result: Result<{ number: string; statusLabel: string }>;
} {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return { state, result: { ok: false, message: "Pedido não encontrado." } };
  const next = STATUSES[order.status].next;
  if (!next) {
    return {
      state,
      result: { ok: false, message: "Este pedido não avança a partir daqui." },
    };
  }
  const cleanTracking = tracking.trim();
  return {
    state: {
      ...state,
      orders: state.orders.map((item) =>
        item.id === orderId
          ? {
              ...item,
              status: next,
              tracking:
                next === "enviado" || next === "entregue"
                  ? cleanTracking || item.tracking
                  : item.tracking,
            }
          : item,
      ),
    },
    result: { ok: true, number: order.number, statusLabel: STATUSES[next].label },
  };
}

export function cancelOrder(
  state: State,
  orderId: string,
  today: string,
): {
  state: State;
  result: Result<{ number: string; refund: boolean }>;
} {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return { state, result: { ok: false, message: "Pedido não encontrado." } };
  if (order.status === "cancelado") {
    return { state, result: { ok: false, message: "Este pedido já está cancelado." } };
  }

  const receivable = state.receivables.find(
    (item) => item.orderId === orderId && item.status !== "cancelado",
  );
  const refund = receivable?.status === "recebido";
  const qtyByProduct = new Map(order.items.map((item) => [item.productId, item.qty]));

  const payables = refund
    ? [
        {
          id: nid("b"),
          description: `Estorno do ${order.number}`,
          supplier: "Cliente",
          category: "Estorno",
          amount: receivable.amount,
          dueOn: today,
          status: "aberto" as const,
          settledOn: null,
        },
        ...state.payables,
      ]
    : state.payables;

  return {
    state: {
      ...state,
      products: state.products.map((product) => {
        const qty = qtyByProduct.get(product.id) ?? 0;
        return qty ? { ...product, stock: product.stock + qty } : product;
      }),
      orders: state.orders.map((item) =>
        item.id === orderId
          ? {
              ...item,
              status: "cancelado",
              invoice:
                item.invoice.status === "pendente"
                  ? { ...item.invoice, status: "cancelada" }
                  : item.invoice.status === "autorizada"
                    ? { ...item.invoice, status: "cancelada" }
                    : item.invoice,
            }
          : item,
      ),
      receivables: state.receivables.map((item) =>
        item.orderId === orderId && item.status === "aberto"
          ? { ...item, status: "cancelado" }
          : item,
      ),
      payables,
    },
    result: { ok: true, number: order.number, refund },
  };
}

export function emitInvoice(
  state: State,
  orderId: string,
  today: string,
): {
  state: State;
  result: Result<{ orderNumber: string; invoiceNumber: string }>;
} {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return { state, result: { ok: false, message: "Pedido não encontrado." } };
  if (order.status === "cancelado") {
    return { state, result: { ok: false, message: "Pedido cancelado não gera nota." } };
  }
  if (order.status === "aberto") {
    return {
      state,
      result: { ok: false, message: "Aprove o pedido antes de emitir a nota." },
    };
  }
  if (order.invoice.status === "autorizada") {
    return { state, result: { ok: false, message: "Este pedido já tem NF-e autorizada." } };
  }
  if (order.invoice.status === "cancelada") {
    return {
      state,
      result: { ok: false, message: "A nota deste pedido já foi cancelada." },
    };
  }
  const invoiceNumber = nextInvoiceNumber(state);
  return {
    state: {
      ...state,
      orders: state.orders.map((item) =>
        item.id === orderId
          ? {
              ...item,
              invoice: { status: "autorizada", number: invoiceNumber, issuedOn: today },
            }
          : item,
      ),
    },
    result: { ok: true, orderNumber: order.number, invoiceNumber },
  };
}

export function adjustStock(
  state: State,
  productId: string,
  delta: number,
): { state: State; result: Result<{ name: string; stock: number }> } {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return { state, result: { ok: false, message: "Produto não encontrado." } };
  if (!Number.isInteger(delta) || delta === 0) {
    return {
      state,
      result: {
        ok: false,
        message: "A quantidade precisa ser um inteiro diferente de zero.",
      },
    };
  }
  const stock = product.stock + delta;
  if (stock < 0) {
    return {
      state,
      result: {
        ok: false,
        message: `A saída deixaria o estoque negativo. Disponível: ${product.stock}.`,
      },
    };
  }
  return {
    state: {
      ...state,
      products: state.products.map((item) =>
        item.id === productId ? { ...item, stock } : item,
      ),
    },
    result: { ok: true, name: product.name, stock },
  };
}

export function updateProduct(
  state: State,
  productId: string,
  patch: { price: number; cost: number; minStock: number },
): { state: State; result: Result<{ name: string }> } {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return { state, result: { ok: false, message: "Produto não encontrado." } };
  if (!Number.isFinite(patch.price) || patch.price <= 0) {
    return { state, result: { ok: false, message: "O preço precisa ser maior que zero." } };
  }
  if (!Number.isFinite(patch.cost) || patch.cost < 0) {
    return { state, result: { ok: false, message: "O custo não pode ser negativo." } };
  }
  if (!Number.isInteger(patch.minStock) || patch.minStock < 0) {
    return {
      state,
      result: { ok: false, message: "O estoque mínimo precisa ser um inteiro." },
    };
  }
  return {
    state: {
      ...state,
      products: state.products.map((item) =>
        item.id === productId
          ? {
              ...item,
              price: roundMoney(patch.price),
              cost: roundMoney(patch.cost),
              minStock: patch.minStock,
            }
          : item,
      ),
    },
    result: { ok: true, name: product.name },
  };
}

export function createProduct(
  state: State,
  input: NewProductInput,
): { state: State; result: Result<{ id: string; name: string }> } {
  const name = input.name.trim();
  const sku = input.sku.trim().toUpperCase();
  const category = input.category.trim();
  if (!name || !sku || !category) {
    return {
      state,
      result: { ok: false, message: "Preencha nome, SKU e categoria." },
    };
  }
  if (state.products.some((product) => product.sku.toUpperCase() === sku)) {
    return { state, result: { ok: false, message: "Já existe um produto com esse SKU." } };
  }
  if (!Number.isFinite(input.price) || input.price <= 0 || !Number.isFinite(input.cost) || input.cost < 0) {
    return {
      state,
      result: { ok: false, message: "Preço e custo precisam ser números válidos." },
    };
  }
  if (!Number.isInteger(input.stock) || input.stock < 0 || !Number.isInteger(input.minStock) || input.minStock < 0) {
    return {
      state,
      result: { ok: false, message: "Estoque e mínimo precisam ser inteiros a partir de zero." },
    };
  }
  const id = nid("p");
  return {
    state: {
      ...state,
      products: [
        {
          id,
          sku,
          name,
          category,
          price: roundMoney(input.price),
          cost: roundMoney(input.cost),
          stock: input.stock,
          minStock: input.minStock,
        },
        ...state.products,
      ],
    },
    result: { ok: true, id, name },
  };
}

export function createCustomer(
  state: State,
  input: NewCustomerInput,
): { state: State; result: Result<{ id: string; name: string }> } {
  const name = input.name.trim();
  const document = input.document.trim();
  const city = input.city.trim();
  const stateUf = input.state.trim().toUpperCase();
  if (!name || !document || !city || stateUf.length !== 2) {
    return {
      state,
      result: { ok: false, message: "Preencha nome, documento, cidade e UF." },
    };
  }
  const id = nid("c");
  return {
    state: {
      ...state,
      customers: [
        {
          id,
          name,
          kind: input.kind,
          document,
          email: input.email.trim(),
          phone: input.phone.trim(),
          city,
          state: stateUf,
        },
        ...state.customers,
      ],
    },
    result: { ok: true, id, name },
  };
}

export function createPayable(
  state: State,
  input: NewPayableInput,
): { state: State; result: Result<{ description: string }> } {
  const description = input.description.trim();
  const supplier = input.supplier.trim();
  const category = input.category.trim();
  if (!description || !supplier || !category) {
    return {
      state,
      result: { ok: false, message: "Preencha descrição, favorecido e categoria." },
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueOn)) {
    return { state, result: { ok: false, message: "Informe o vencimento." } };
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { state, result: { ok: false, message: "O valor precisa ser maior que zero." } };
  }
  return {
    state: {
      ...state,
      payables: [
        {
          id: nid("b"),
          description,
          supplier,
          category,
          amount: roundMoney(input.amount),
          dueOn: input.dueOn,
          status: "aberto",
          settledOn: null,
        },
        ...state.payables,
      ],
    },
    result: { ok: true, description },
  };
}

export function settleReceivable(
  state: State,
  receivableId: string,
  today: string,
): { state: State; result: Result<{ description: string }> } {
  const title = state.receivables.find((item) => item.id === receivableId);
  if (!title) return { state, result: { ok: false, message: "Conta não encontrada." } };
  if (title.status !== "aberto") {
    return { state, result: { ok: false, message: "Esta conta não está em aberto." } };
  }
  return {
    state: {
      ...state,
      receivables: state.receivables.map((item) =>
        item.id === receivableId
          ? { ...item, status: "recebido", settledOn: today }
          : item,
      ),
    },
    result: { ok: true, description: title.description },
  };
}

export function settlePayable(
  state: State,
  payableId: string,
  today: string,
): { state: State; result: Result<{ description: string }> } {
  const title = state.payables.find((item) => item.id === payableId);
  if (!title) return { state, result: { ok: false, message: "Conta não encontrada." } };
  if (title.status !== "aberto") {
    return { state, result: { ok: false, message: "Esta conta não está em aberto." } };
  }
  return {
    state: {
      ...state,
      payables: state.payables.map((item) =>
        item.id === payableId ? { ...item, status: "pago", settledOn: today } : item,
      ),
    },
    result: { ok: true, description: title.description },
  };
}
