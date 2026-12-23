import { PRODUCTS, nextStage, osNumber } from "@/lib/catalog";
import { isAlbum } from "@/lib/album";
import { assignAlbums, groupKey } from "@/lib/groups";
import { findGraduate, findSale, findSeller } from "@/lib/lookup";
import { saleLocked } from "@/lib/totals";
import { emailLooksValid, normalizeEmail } from "@/lib/accounts";
import { isMagazinePage } from "@/lib/magazine";
import { PRICE_KEYS } from "@/lib/prices";
import type {
  Account,
  ContractPatch,
  Graduate,
  GraduateDraft,
  ItemKind,
  MagazinePage,
  Montage,
  MontageTemplate,
  PriceKey,
  PriceTable,
  Result,
  Role,
  Sale,
  SaleItem,
  Seller,
  State,
  UnitSaleInput,
} from "@/lib/types";
import { cleanFileName } from "@/lib/files";
import {
  cleanDropbox,
  cleanMoney,
  cleanQty,
  cleanSignature,
  cleanText,
  cleanTracking,
  parseGraduate,
  parseKind,
  parsePayment,
  cleanDate,
} from "@/lib/validate";

type Outcome<T extends object> = { state: State; result: Result<T> };

function fail<T extends object>(state: State, message: string): Outcome<T> {
  return { state, result: { ok: false, message } };
}

function takeId(state: State, prefix: string): { state: State; id: string } {
  return {
    state: { ...state, seq: state.seq + 1 },
    id: `${prefix}${state.seq}`,
  };
}

function replaceSale(state: State, sale: Sale): State {
  return {
    ...state,
    sales: state.sales.map((item) => (item.id === sale.id ? sale : item)),
  };
}

function mapItem(sale: Sale, itemId: string, change: (item: SaleItem) => SaleItem): Sale | null {
  const current = sale.items.find((item) => item.id === itemId);
  if (!current) return null;
  return { ...sale, items: sale.items.map((item) => (item.id === itemId ? change(item) : item)) };
}

export function saveGraduate(
  state: State,
  input: { id: string | null; draft: GraduateDraft; fileName: string | null },
): Outcome<{ id: string }> {
  const parsed = parseGraduate(input.draft);
  if (!parsed.ok) return fail(state, parsed.message);
  if (input.id) {
    const current = state.graduates.find((item) => item.id === input.id);
    if (!current) return fail(state, "Formando não encontrado.");
    let fileName = current.fileName;
    if (input.fileName) {
      const cleaned = cleanFileName(input.fileName);
      if (!cleaned) return fail(state, "O nome do arquivo não está válido.");
      fileName = cleaned;
    }
    if (!fileName) {
      return fail(state, "Envie um arquivo para concluir o cadastro. Um arquivo basta.");
    }
    const next: Graduate = { ...parsed.value, id: current.id, fileName };
    return {
      state: {
        ...state,
        graduates: state.graduates.map((item) => (item.id === next.id ? next : item)),
      },
      result: { ok: true, message: `${next.name} atualizado.`, data: { id: next.id } },
    };
  }
  const named = input.fileName ? cleanFileName(input.fileName) : null;
  if (!named) {
    return fail(state, "Envie um arquivo para concluir o cadastro. Um arquivo basta.");
  }
  const taken = takeId(state, "g");
  const created: Graduate = { ...parsed.value, id: taken.id, fileName: named };
  return {
    state: { ...taken.state, graduates: [created, ...taken.state.graduates] },
    result: { ok: true, message: `${created.name} entrou na carteira.`, data: { id: created.id } },
  };
}

const PRODUCT_LIMIT = 5;

export function updateContract(
  state: State,
  saleId: string,
  patch: ContractPatch,
): Outcome<{ saleId: string }> {
  const sale = findSale(state, saleId);
  if (!sale) return fail(state, "Contrato não encontrado.");
  if (sale.cancelled) return fail(state, "Esse contrato foi cancelado.");
  const deadline = cleanDate(patch.deadline);
  if (!deadline) return fail(state, "O prazo não está válido.");
  const payment = parsePayment(patch.payment);
  if (!payment) return fail(state, "Escolha a forma de pagamento.");
  const installments = payment === "pix" || payment === "dinheiro" ? 1 : patch.installments;
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    return fail(state, "As parcelas vão de 1 a 12.");
  }
  const discount = cleanMoney(patch.discount);
  if (discount === null) return fail(state, "O desconto não está válido.");
  const signatureGraduate = cleanSignature(patch.signatureGraduate);
  const signatureSeller = cleanSignature(patch.signatureSeller);
  if (signatureGraduate === null || signatureSeller === null) {
    return fail(state, "A assinatura precisa ser feita na tela do contrato.");
  }
  const locked = saleLocked(sale);
  if (
    locked &&
    (payment !== sale.payment || installments !== sale.installments || discount !== sale.discount)
  ) {
    return fail(state, "Valores e pagamento ficam travados depois que um item entra em produção.");
  }
  if (patch.items.length !== sale.items.length) {
    return fail(state, "Os itens do contrato não fecham com a venda.");
  }

  const items: SaleItem[] = [];
  const seen = new Set<string>();
  for (const raw of patch.items) {
    if (seen.has(raw.id)) return fail(state, "Os itens do contrato não fecham com a venda.");
    seen.add(raw.id);
    const current = sale.items.find((item) => item.id === raw.id);
    if (!current) return fail(state, "Um item do contrato não foi encontrado.");
    const link = cleanDropbox(raw.dropboxUrl);
    if (!link.ok) return fail(state, `${PRODUCTS[current.kind].label}: ${link.message}`);
    if (current.stage === "entregue" && link.url !== current.dropboxUrl) {
      return fail(state, `${PRODUCTS[current.kind].label} já foi entregue. O arquivo fica como está.`);
    }
    if (current.stage !== "venda" && !link.url && current.dropboxUrl) {
      return fail(state, `Não dá para tirar o arquivo de ${PRODUCTS[current.kind].label} depois da venda.`);
    }
    const tracking = cleanTracking(raw.tracking);
    if (tracking === null) {
      return fail(state, "O rastreio usa letras e números, sem espaço.");
    }
    const details = cleanText(raw.details, 280);
    const detailsLocked = current.stage === "conferencia" || current.stage === "envio" || current.stage === "entregue";
    if (detailsLocked && details !== current.details) {
      return fail(state, `A personalização de ${PRODUCTS[current.kind].label} fica travada nesta etapa.`);
    }
    let qty = current.qty;
    let unitPrice = current.unitPrice;
    if (!locked) {
      const nextQty = cleanQty(raw.qty);
      if (nextQty === null) return fail(state, `A quantidade de ${PRODUCTS[current.kind].label} fica entre 1 e 20.`);
      const nextPrice = cleanMoney(raw.unitPrice);
      if (nextPrice === null) return fail(state, `O preço de ${PRODUCTS[current.kind].label} não está válido.`);
      qty = nextQty;
      unitPrice = nextPrice;
    }
    items.push({ ...current, qty, unitPrice, details, dropboxUrl: link.url, tracking });
  }

  const digitalExtra = sale.digital && typeof sale.digitalPrice === "number" ? sale.digitalPrice : 0;
  const gross = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0) + digitalExtra;
  if (discount > gross) return fail(state, "O desconto não pode passar do valor dos itens.");

  const next: Sale = {
    ...sale,
    deadline,
    payment,
    installments,
    discount,
    notes: cleanText(patch.notes, 800),
    clause: cleanText(patch.clause, 800),
    signatureGraduate,
    signatureSeller,
    items,
  };
  return {
    state: replaceSale(state, next),
    result: { ok: true, message: `Contrato ${sale.number} salvo neste aparelho.`, data: { saleId } },
  };
}

export function advanceItem(
  state: State,
  saleId: string,
  itemId: string,
  today: string,
  tracking = "",
): Outcome<{ saleId: string }> {
  const sale = findSale(state, saleId);
  if (!sale) return fail(state, "Contrato não encontrado.");
  if (sale.cancelled) return fail(state, "Esse contrato foi cancelado.");
  const item = sale.items.find((entry) => entry.id === itemId);
  if (!item) return fail(state, "Item não encontrado.");
  const graduate = findGraduate(state, sale.graduateId);
  const label = PRODUCTS[item.kind].label;
  const next = nextStage(item.stage);
  if (!next) return fail(state, `${label} já foi entregue.`);
  const code = cleanTracking(tracking || item.tracking);
  if (code === null) return fail(state, "O rastreio usa letras e números, sem espaço.");
  const updated = mapItem(sale, itemId, (current) => ({
    ...current,
    stage: next,
    updatedOn: today,
    tracking: next === "envio" || next === "entregue" ? code : current.tracking,
    returnNote: next === "conferencia" ? "" : current.returnNote,
  }));
  if (!updated) return fail(state, "Item não encontrado.");
  const who = graduate?.name ?? "o formando";
  return {
    state: replaceSale(state, updated),
    result: {
      ok: true,
      message: `${label} de ${who} foi para ${next === "producao" ? "produção" : next === "conferencia" ? "conferência" : next === "envio" ? "envio" : "entregue"}.`,
      data: { saleId },
    },
  };
}

export function returnItem(
  state: State,
  saleId: string,
  itemId: string,
  note: string,
  today: string,
): Outcome<{ saleId: string }> {
  const sale = findSale(state, saleId);
  if (!sale) return fail(state, "Contrato não encontrado.");
  if (sale.cancelled) return fail(state, "Esse contrato foi cancelado.");
  const item = sale.items.find((entry) => entry.id === itemId);
  if (!item) return fail(state, "Item não encontrado.");
  if (item.stage !== "conferencia") {
    return fail(state, "A devolução sai da conferência e volta para produção.");
  }
  const reason = cleanText(note, 280);
  if (reason.length < 5) {
    return fail(state, "Diga o que a conferência recusou, para a produção saber o que refazer.");
  }
  const updated = mapItem(sale, itemId, (current) => ({
    ...current,
    stage: "producao",
    returnNote: reason,
    updatedOn: today,
  }));
  if (!updated) return fail(state, "Item não encontrado.");
  return {
    state: replaceSale(state, updated),
    result: {
      ok: true,
      message: `${PRODUCTS[item.kind].label} voltou para produção. OS ${osNumber(sale.number, item.kind)}.`,
      data: { saleId },
    },
  };
}

export function placeUnitSale(
  state: State,
  input: UnitSaleInput,
  today: string,
): Outcome<{ saleIds: string[]; unitId: string }> {
  const seller = findSeller(state, input.sellerId);
  if (!seller || (seller.role !== "vendedor" && seller.role !== "admin")) {
    return fail(state, "Entre com o login de vendedor ou admin para registrar a venda.");
  }
  const unit = (state.units ?? []).find((entry) => entry.id === input.unitId);
  if (!unit) return fail(state, "Escolha a unidade da venda.");
  const members = state.graduates.filter(
    (graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn,
  );
  if (members.length === 0) return fail(state, "Cadastre os formandos da unidade antes de vender.");
  const sold = new Set(state.sales.map((sale) => sale.graduateId));
  const pending = members.filter((graduate) => !sold.has(graduate.id));
  if (pending.length === 0) return fail(state, "Os formandos desta unidade já têm contrato fechado.");

  const deadline = cleanDate(input.deadline);
  if (!deadline) return fail(state, "Informe o prazo combinado.");
  const payment = parsePayment(input.payment);
  if (!payment) return fail(state, "Escolha a forma de pagamento.");
  const installments = payment === "pix" || payment === "dinheiro" ? 1 : input.installments;
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    return fail(state, "As parcelas vão de 1 a 12.");
  }
  const discount = cleanMoney(input.discount);
  if (discount === null) return fail(state, "O desconto não está válido.");
  if (input.items.length === 0) {
    return fail(state, "Escolha pelo menos um item: álbum, diploma, foto-tela, revista ou álbum com estojo.");
  }
  if (input.items.length > PRODUCT_LIMIT) {
    return fail(state, "Uma venda leva no máximo um de cada item.");
  }

  const seen = new Set<string>();
  const shared: Omit<SaleItem, "id" | "fileName">[] = [];
  for (const raw of input.items) {
    const kind = parseKind(raw.kind);
    if (!kind || seen.has(kind)) {
      return fail(state, "Cada item entra uma vez na venda. Ajuste a quantidade se precisar de mais de um.");
    }
    seen.add(kind);
    const qty = cleanQty(raw.qty);
    if (qty === null) return fail(state, `A quantidade de ${PRODUCTS[kind].label} fica entre 1 e 20.`);
    const unitPrice = cleanMoney(raw.unitPrice);
    if (unitPrice === null) return fail(state, `O preço de ${PRODUCTS[kind].label} não está válido.`);
    const link = cleanDropbox(raw.dropboxUrl);
    if (!link.ok) return fail(state, `${PRODUCTS[kind].label}: ${link.message}`);
    shared.push({
      kind,
      qty,
      unitPrice,
      details: cleanText(raw.details, 280),
      dropboxUrl: link.url,
      stage: "producao",
      tracking: "",
      returnNote: "",
      updatedOn: today,
    });
  }

  let digitalPrice = 0;
  if (input.digital) {
    const priced = cleanMoney(input.digitalPrice);
    if (priced === null) return fail(state, "O preço do arquivo digital não está válido.");
    digitalPrice = priced;
  }
  const gross = shared.reduce((sum, item) => sum + item.qty * item.unitPrice, 0) + digitalPrice;
  if (discount > gross) return fail(state, "O desconto não pode passar do valor dos itens.");

  const files = new Map(input.graduates.map((entry) => [entry.graduateId, entry]));
  let current = state;
  const created: Sale[] = [];
  const graduates = [...state.graduates];
  for (const graduate of pending) {
    const attached = files.get(graduate.id);
    if (!attached) return fail(state, `Falta o arquivo de ${graduate.name}.`);
    const personal = attached.fileName.trim() ? cleanFileName(attached.fileName) : "";
    if (attached.fileName.trim() && !personal) {
      return fail(state, `O arquivo pessoal de ${graduate.name} não está válido.`);
    }
    const items: SaleItem[] = [];
    for (const item of shared) {
      const named = attached.items.find((entry) => entry.kind === item.kind)?.fileName.trim() ?? "";
      const fileName = named ? cleanFileName(named) : null;
      if (!fileName) return fail(state, `Envie o arquivo de ${PRODUCTS[item.kind].label} de ${graduate.name}.`);
      items.push({ ...item, id: "", fileName });
    }
    const reserved = graduate.contractNumber?.trim() ?? "";
    if (!reserved) current = { ...current, saleSeq: current.saleSeq + 1 };
    const number = reserved || `CT-${current.saleSeq - 1}`;
    if (current.sales.some((sale) => sale.number === number) || created.some((sale) => sale.number === number)) {
      return fail(state, `O número ${number} já está em outro contrato.`);
    }
    const taken = takeId(current, "s");
    current = taken.state;
    const sale: Sale = {
      id: taken.id,
      number,
      sellerId: seller.id,
      graduateId: graduate.id,
      createdOn: today,
      deadline,
      payment,
      installments,
      discount,
      notes: cleanText(input.notes, 800),
      clause: "",
      signatureGraduate: "",
      signatureSeller: "",
      digital: input.digital,
      digitalPrice,
      items: items.map((item) => ({ ...item, id: `${taken.id}-${item.kind}` })),
    };
    created.push(sale);
    const index = graduates.findIndex((person) => person.id === graduate.id);
    if (index >= 0) {
      graduates[index] = {
        ...graduates[index],
        contractNumber: number,
        fileName: personal || graduates[index].fileName || "",
      };
    }
  }

  let drafted: State = {
    ...current,
    graduates,
    sales: [...created, ...current.sales],
    groups: current.groups ?? [],
    units: current.units ?? [],
  };
  for (const sale of created) drafted = assignAlbums(drafted, sale);
  const names = created.map((sale) => sale.number).join(", ");
  return {
    state: drafted,
    result: {
      ok: true,
      message: `Unidade ${unit.school} vendida. Contratos ${names}.`,
      data: { saleIds: created.map((sale) => sale.id), unitId: unit.id },
    },
  };
}

export function cancelSale(state: State, saleId: string): Outcome<{ saleId: string }> {
  const sale = findSale(state, saleId);
  if (!sale) return fail(state, "Contrato não encontrado.");
  if (sale.cancelled) return fail(state, "Esse formando já está cancelado.");
  const graduate = findGraduate(state, sale.graduateId);
  const who = graduate?.name ?? "o formando";
  return {
    state: replaceSale(state, { ...sale, cancelled: true }),
    result: {
      ok: true,
      message: `Contrato ${sale.number} de ${who} cancelado. Os outros formandos da unidade continuam.`,
      data: { saleId },
    },
  };
}

export function scheduleVisit(
  state: State,
  input: { actorId: string; sellerId: string; name: string; on: string; note: string },
  today: string,
): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor || (actor.role !== "admin" && actor.role !== "vendedor")) {
    return fail(state, "Entre com o login de vendedor ou admin para marcar a visita.");
  }
  const seller = actor.role === "vendedor" ? actor : findSeller(state, input.sellerId);
  if (!seller || seller.role !== "vendedor") {
    return fail(state, "Escolha o vendedor que vai na casa.");
  }
  const name = cleanText(input.name, 80);
  if (name.length < 2) return fail(state, "Digite o nome do formando.");
  const on = cleanDate(input.on);
  if (!on) return fail(state, "Informe o dia da visita.");
  if (on < today) return fail(state, "A visita precisa ser hoje ou um dia seguinte.");
  const duplicate = state.visits.some(
    (visit) => visit.sellerId === seller.id && visit.name.localeCompare(name, "pt-BR", { sensitivity: "accent" }) === 0 && visit.on === on,
  );
  if (duplicate) return fail(state, "Essa visita já está na agenda desse vendedor.");
  const taken = takeId(state, "t");
  const visit = {
    id: taken.id,
    sellerId: seller.id,
    graduateId: "",
    name,
    on,
    note: cleanText(input.note, 200),
  };
  return {
    state: { ...taken.state, visits: [...taken.state.visits, visit] },
    result: {
      ok: true,
      message: `Visita de ${seller.name} marcada na casa de ${name}.`,
      data: { id: visit.id },
    },
  };
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

function clip(value: string, max: number): string {
  return value.slice(0, max);
}

function cleanTemplates(templates: MontageTemplate[] | undefined): MontageTemplate[] {
  if (!Array.isArray(templates)) return [];
  const cleaned: MontageTemplate[] = [];
  for (const template of templates) {
    if (!template || typeof template.id !== "string" || typeof template.name !== "string") continue;
    const slots = Array.isArray(template.slots)
      ? template.slots
          .filter(
            (slot) =>
              slot &&
              [slot.x, slot.y, slot.w, slot.h].every((value) => typeof value === "number" && Number.isFinite(value)),
          )
          .slice(0, 12)
          .map((slot) => ({
            x: Math.min(1, Math.max(0, slot.x)),
            y: Math.min(1, Math.max(0, slot.y)),
            w: Math.min(1, Math.max(0, slot.w)),
            h: Math.min(1, Math.max(0, slot.h)),
          }))
      : [];
    if (slots.length === 0) continue;
    cleaned.push({
      id: template.id.slice(0, 80),
      name: template.name.slice(0, 120),
      under: template.under !== false,
      slots,
    });
    if (cleaned.length >= 40) break;
  }
  return cleaned;
}

export function registerAccount(
  state: State,
  input: { id: string; name: string; email: string; role: Role; phone?: string },
): Outcome<{ sellerId: string }> {
  const email = normalizeEmail(input.email);
  if (!emailLooksValid(email)) return fail(state, "Informe um e-mail válido.");
  if (state.accounts.some((account) => account.email === email)) return fail(state, "Já existe uma conta com esse e-mail.");
  const name = cleanText(input.name, 80);
  if (name.length < 2) return fail(state, "Informe o nome de quem vai usar o Sync.");
  if (input.role !== "admin" && input.role !== "vendedor" && input.role !== "operador") {
    return fail(state, "Escolha admin, vendedor ou operador.");
  }
  const id = input.id.trim();
  if (!/^[aov]-[a-z0-9]+$/i.test(id) || state.sellers.some((seller) => seller.id === id)) {
    return fail(state, "Não foi possível guardar essa conta neste navegador.");
  }
  const seller: Seller = { id, name, phone: cleanText(input.phone ?? "", 40), role: input.role };
  const account: Account = { id: `c-${id}`, sellerId: id, email };
  return {
    state: { ...state, sellers: [...state.sellers, seller], accounts: [...state.accounts, account] },
    result: { ok: true, message: `Conta de ${name} criada.`, data: { sellerId: id } },
  };
}

export function setAccountRole(state: State, input: { email: string; role: Role }): Outcome<{ sellerId: string }> {
  const email = normalizeEmail(input.email);
  if (input.role !== "admin" && input.role !== "vendedor" && input.role !== "operador") {
    return fail(state, "Escolha admin, vendedor ou operador.");
  }
  const account = state.accounts.find((item) => item.email === email);
  const seller = account ? findSeller(state, account.sellerId) : null;
  if (!account || !seller) return fail(state, "Não há conta com esse e-mail neste navegador.");
  const admins = state.sellers.filter((person) => person.role === "admin");
  if (seller.role === "admin" && input.role !== "admin" && admins.length < 2) {
    return fail(state, "O Sync precisa de pelo menos um admin.");
  }
  return {
    state: {
      ...state,
      sellers: state.sellers.map((person) => (person.id === seller.id ? { ...person, role: input.role } : person)),
    },
    result: {
      ok: true,
      message: input.role === "admin" ? `${seller.name} agora é admin.` : `${seller.name} deixou de ser admin.`,
      data: { sellerId: seller.id },
    },
  };
}

function readPriceTable(raw: Partial<Record<PriceKey, number>>): PriceTable | null {
  const table: PriceTable = {};
  for (const key of PRICE_KEYS) {
    if (raw[key] === undefined) continue;
    const priced = cleanMoney(raw[key]);
    if (priced === null) return null;
    table[key] = priced;
  }
  return table;
}

export function setPrices(
  state: State,
  input: { actorId: string; sellerId: string; table: Partial<Record<PriceKey, number>> | null },
): Outcome<object> {
  const actor = findSeller(state, input.actorId);
  if (!actor || actor.role !== "admin") return fail(state, "Só o admin muda a precificação.");
  if (input.sellerId === "todos") {
    const table = input.table ? readPriceTable(input.table) : null;
    if (!table) return fail(state, "Um dos preços não está válido.");
    return {
      state: { ...state, prices: { ...state.prices, all: table, settled: true } },
      result: { ok: true, message: "Preços de todos atualizados.", data: {} },
    };
  }
  const person = findSeller(state, input.sellerId);
  if (!person) return fail(state, "Escolha a pessoa da precificação.");
  if (!input.table) {
    const users = { ...state.prices.users };
    delete users[person.id];
    return {
      state: { ...state, prices: { ...state.prices, users } },
      result: { ok: true, message: `${person.name} volta a usar o preço de todos.`, data: {} },
    };
  }
  const table = readPriceTable(input.table);
  if (!table) return fail(state, "Um dos preços não está válido.");
  const users = { ...state.prices.users };
  if (Object.keys(table).length === 0) delete users[person.id];
  else users[person.id] = table;
  return {
    state: { ...state, prices: { ...state.prices, users, settled: true } },
    result: {
      ok: true,
      message: Object.keys(table).length === 0 ? `${person.name} volta a usar o preço de todos.` : `Preços de ${person.name} atualizados.`,
      data: {},
    },
  };
}

export function setClauses(state: State, input: { actorId: string; clauses: string[] }): Outcome<object> {
  const actor = findSeller(state, input.actorId);
  if (!actor || actor.role !== "admin") return fail(state, "Só o admin muda as cláusulas.");
  if (!Array.isArray(input.clauses)) return fail(state, "Inclua pelo menos uma cláusula.");
  const clauses = input.clauses.map((item) => cleanText(item, 400)).filter(Boolean).slice(0, 20);
  if (clauses.length === 0) return fail(state, "Inclua pelo menos uma cláusula.");
  return {
    state: { ...state, clauses },
    result: { ok: true, message: "Cláusulas padrão atualizadas. Os próximos contratos usam este texto.", data: {} },
  };
}

function cleanPages(pages: MagazinePage[] | undefined, photoIds: Set<string>): MagazinePage[] {
  if (!Array.isArray(pages)) return [];
  const cleaned: MagazinePage[] = [];
  for (const page of pages) {
    if (!isMagazinePage(page)) continue;
    const id = page.id.slice(0, 80);
    if (page.kind === "capa") {
      cleaned.push({
        id,
        kind: "capa",
        title: clip(page.title, 80),
        subtitle: clip(page.subtitle, 120),
        line: clip(page.line, 160),
      });
    } else if (page.kind === "texto") {
      cleaned.push({
        id,
        kind: "texto",
        title: clip(page.title, 80),
        body: clip(page.body, 1500),
      });
    } else if (photoIds.has(page.photoId)) {
      cleaned.push({
        id,
        kind: "foto",
        photoId: page.photoId,
        caption: clip(page.caption, 180),
      });
    }
  }
  return cleaned;
}

function assemblyKind(kind: string | undefined): kind is ItemKind {
  return kind === "album" || kind === "album_estojo" || kind === "revista" || kind === "diploma" || kind === "foto_tela";
}

export function updateMontage(
  state: State,
  input: { actorId: string; montage: Montage; today: string },
): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor) return fail(state, "Entre com um login para montar.");
  const sale = input.montage.saleId ? findSale(state, input.montage.saleId) : null;
  let kind: ItemKind;
  let saleId = "";
  let itemId = input.montage.itemId || input.montage.id;
  if (input.montage.saleId) {
    if (!sale) return fail(state, "Contrato não encontrado.");
    const item = sale.items.find((entry) => entry.id === input.montage.itemId);
    if (!item) return fail(state, "Item não encontrado.");
    if (!assemblyKind(item.kind)) return fail(state, "Esse item não entra em montagem.");
    kind = item.kind;
    saleId = sale.id;
    itemId = item.id;
  } else {
    if (!assemblyKind(input.montage.kind)) return fail(state, "Escolha revista, álbum, diploma ou foto-tela.");
    kind = input.montage.kind;
    itemId = input.montage.id || input.montage.itemId;
  }
  const previous = state.montages.find((entry) => entry.id === itemId);
  const publishing = input.montage.published === true;
  const photos = input.montage.photos
    .filter((photo) => photo.id && photo.name)
    .map((photo) => ({ id: photo.id, name: photo.name.slice(0, 120) }));
  const ids = new Set(photos.map((photo) => photo.id));
  const montage: Montage = {
    id: itemId,
    saleId,
    itemId,
    kind,
    photos,
    excluded: input.montage.excluded.filter((id) => ids.has(id)),
    canvasFormat: input.montage.canvasFormat === "40x30" ? "40x30" : "30x40",
    canvasFit: input.montage.canvasFit === "escala" ? "escala" : "recorte",
    canvasPhotoId: ids.has(input.montage.canvasPhotoId) ? input.montage.canvasPhotoId : photos[0]?.id ?? "",
    cropX: clampUnit(input.montage.cropX),
    cropY: clampUnit(input.montage.cropY),
    pages: cleanPages(input.montage.pages, ids),
    useTemplates: input.montage.useTemplates === true,
    templates: cleanTemplates(input.montage.templates),
    albumFormat: input.montage.albumFormat === "355x265" ? "355x265" : "305x235",
    albumFit: input.montage.albumFit === "recortar" ? "recortar" : "achatar",
    published: publishing,
    authorId: previous?.authorId || (publishing ? input.actorId : undefined),
    publishedOn: previous?.publishedOn || (publishing ? input.today : undefined),
    title: clip(input.montage.title ?? previous?.title ?? "", 80),
    tags: cleanTags(
      publishing && !saleId && (kind === "album" || kind === "album_estojo" || kind === "diploma")
        ? [...(input.montage.tags ?? previous?.tags ?? []), "Sem contrato"]
        : (input.montage.tags ?? previous?.tags ?? []),
    ),
  };
  const exists = state.montages.some((entry) => entry.id === montage.id);
  let next: State = {
    ...state,
    montages: exists
      ? state.montages.map((entry) => (entry.id === montage.id ? montage : entry))
      : [montage, ...state.montages],
  };
  if (montage.published && sale) {
    const item = sale.items.find((entry) => entry.id === itemId);
    if (item?.stage === "venda") {
      next = replaceSale(next, {
        ...sale,
        items: sale.items.map((entry) => (entry.id === itemId ? { ...entry, stage: "producao" } : entry)),
      });
    }
  }
  return {
    state: next,
    result: { ok: true, message: "Montagem salva.", data: { id: montage.id } },
  };
}

export function cancelVisit(state: State, input: { actorId: string; visitId: string }): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor || (actor.role !== "admin" && actor.role !== "vendedor")) {
    return fail(state, "Entre com o login de vendedor ou admin para desmarcar a visita.");
  }
  const visit = state.visits.find((item) => item.id === input.visitId);
  if (!visit) return fail(state, "Visita não encontrada.");
  if (actor.role === "vendedor" && visit.sellerId !== actor.id) {
    return fail(state, "Essa visita é de outro vendedor.");
  }
  return {
    state: { ...state, visits: state.visits.filter((item) => item.id !== visit.id) },
    result: { ok: true, message: "Visita desmarcada.", data: { id: visit.id } },
  };
}

export function updateProfile(
  state: State,
  input: { actorId: string; sellerId: string; phone: string; about: string },
): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor) return fail(state, "Entre para editar o perfil.");
  if (actor.role !== "admin" && actor.id !== input.sellerId) {
    return fail(state, "Esse perfil é de outra pessoa.");
  }
  const seller = findSeller(state, input.sellerId);
  if (!seller) return fail(state, "Perfil não encontrado.");
  const phone = cleanText(input.phone, 40);
  const about = cleanText(input.about, 280);
  return {
    state: {
      ...state,
      sellers: state.sellers.map((person) => (person.id === seller.id ? { ...person, phone, about } : person)),
    },
    result: { ok: true, message: "Perfil atualizado.", data: { id: seller.id } },
  };
}

export function cleanTags(value: string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value) {
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, 24);
    const key = tag.toLocaleLowerCase("pt-BR");
    if (tag.length < 2 || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === 8) break;
  }
  return tags;
}

export function setProductionTags(
  state: State,
  input: { actorId: string; saleId?: string; itemId?: string; montageId?: string; tags: string[] },
): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor || (actor.role !== "admin" && actor.role !== "operador")) {
    return fail(state, "Só admin e operador marcam tags.");
  }
  const tags = cleanTags(input.tags);
  if (input.saleId && input.itemId) {
    const sale = findSale(state, input.saleId);
    const item = sale?.items.find((entry) => entry.id === input.itemId);
    if (!sale || !item) return fail(state, "Item não encontrado.");
    return {
      state: replaceSale(state, {
        ...sale,
        items: sale.items.map((entry) => (entry.id === item.id ? { ...entry, tags } : entry)),
      }),
      result: { ok: true, message: "Tags atualizadas.", data: { id: item.id } },
    };
  }
  const montage = state.montages.find((entry) => entry.id === input.montageId);
  if (!montage) return fail(state, "Montagem não encontrada.");
  return {
    state: {
      ...state,
      montages: state.montages.map((entry) => (entry.id === montage.id ? { ...entry, tags } : entry)),
    },
    result: { ok: true, message: "Tags atualizadas.", data: { id: montage.id } },
  };
}

export function createProductionGroup(
  state: State,
  input: { actorId: string; name: string; month: string; itemIds: string[] },
): Outcome<{ id: string }> {
  const actor = findSeller(state, input.actorId);
  if (!actor || (actor.role !== "admin" && actor.role !== "operador")) {
    return fail(state, "Só admin e operador criam grupo.");
  }
  const name = cleanText(input.name, 40);
  if (name.length < 2) return fail(state, "Dê um nome ao grupo.");
  const month = /^\d{4}-\d{2}$/.test(input.month) ? input.month : "";
  if (!month) return fail(state, "Escolha o mês do grupo.");
  const albums = new Set(
    state.sales.flatMap((sale) => sale.items.filter((item) => isAlbum(item.kind)).map((item) => item.id)),
  );
  const itemIds = [...new Set(input.itemIds.filter((id) => albums.has(id)))];
  if (itemIds.length === 0) return fail(state, "Marque ao menos um álbum.");
  const key = groupKey(name);
  const existing = (state.groups ?? []).find((group) => group.month === month && groupKey(group.name) === key);
  const taken = existing ? null : takeId(state, "g");
  const id = existing?.id ?? taken?.id ?? "";
  const base = taken?.state ?? state;
  const without = (base.groups ?? []).map((group) => ({
    ...group,
    itemIds: group.itemIds.filter((itemId) => !itemIds.includes(itemId) || group.id === id),
  }));
  const groups = existing
    ? without.map((group) =>
        group.id === existing.id ? { ...group, name, itemIds: [...new Set([...group.itemIds, ...itemIds])] } : group,
      )
    : [{ id, name, month, itemIds, manual: true }, ...without];
  return {
    state: { ...base, groups: groups.filter((group) => group.itemIds.length > 0) },
    result: { ok: true, message: `Grupo ${name} atualizado.`, data: { id } },
  };
}
