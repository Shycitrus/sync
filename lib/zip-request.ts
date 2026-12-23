import { isItemKind, isPayment, isStage, PRODUCTS } from "@/lib/catalog";
import type { ContractFile } from "@/lib/contract-html";
import { findGraduate, findSeller } from "@/lib/lookup";
import type { Sale, State } from "@/lib/types";
import {
  cleanDate,
  cleanDropbox,
  cleanMoney,
  cleanName,
  cleanOptionalDate,
  cleanPhone,
  cleanQty,
  cleanSignature,
  cleanText,
  cleanUf,
  cleanEmail,
} from "@/lib/validate";

export type ZipRequest = ContractFile;

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

export function zipRequestFromSale(state: State, sale: Sale): ZipRequest | null {
  const graduate = findGraduate(state, sale.graduateId);
  const seller = findSeller(state, sale.sellerId);
  if (!graduate || !seller) return null;
  return {
    number: sale.number,
    createdOn: sale.createdOn,
    deadline: sale.deadline,
    payment: sale.payment,
    installments: sale.installments,
    discount: sale.discount,
    notes: sale.notes,
    clause: sale.clause,
    clauses: state.clauses,
    digital: sale.digital,
    digitalPrice: sale.digitalPrice,
    signatureGraduate: sale.signatureGraduate,
    signatureSeller: sale.signatureSeller,
    graduate: {
      name: graduate.name,
      phone: graduate.phone,
      email: graduate.email,
      course: graduate.course,
      institution: graduate.institution,
      className: graduate.className,
      ceremonyOn: graduate.ceremonyOn,
      address: graduate.address,
      city: graduate.city,
      state: graduate.state,
    },
    seller: { name: seller.name, phone: seller.phone },
    items: sale.items.map((item) => ({
      kind: item.kind,
      qty: item.qty,
      unitPrice: item.unitPrice,
      details: item.details,
      dropboxUrl: item.dropboxUrl,
      fileName: item.fileName || "",
      stage: item.stage,
    })),
  };
}

export function parseZipRequest(
  input: unknown,
): { ok: true; value: ZipRequest } | { ok: false; message: string } {
  if (!input || typeof input !== "object") return fail("Não entendi o pedido do ZIP.");
  const body = input as Record<string, unknown>;
  if (!/^CT-\d{4,6}$/.test(String(body.number ?? ""))) {
    return fail("O número do contrato não está válido.");
  }
  const createdOn = cleanDate(String(body.createdOn ?? ""));
  const deadline = cleanDate(String(body.deadline ?? ""));
  if (!createdOn || !deadline) return fail("As datas do contrato não estão válidas.");
  const paymentRaw = String(body.payment ?? "");
  if (!isPayment(paymentRaw)) return fail("A forma de pagamento não está válida.");
  const payment = paymentRaw;
  const installments = Number(body.installments);
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    return fail("As parcelas não estão válidas.");
  }
  const discount = cleanMoney(Number(body.discount));
  if (discount === null) return fail("O desconto não está válido.");
  const signatureGraduate = cleanSignature(String(body.signatureGraduate ?? ""));
  const signatureSeller = cleanSignature(String(body.signatureSeller ?? ""));
  if (signatureGraduate === null || signatureSeller === null) {
    return fail("A assinatura do contrato não pôde entrar no ZIP.");
  }
  const graduateRaw = body.graduate;
  const sellerRaw = body.seller;
  if (!graduateRaw || typeof graduateRaw !== "object" || !sellerRaw || typeof sellerRaw !== "object") {
    return fail("Faltam o formando ou o vendedor no contrato.");
  }
  const graduate = graduateRaw as Record<string, unknown>;
  const seller = sellerRaw as Record<string, unknown>;
  const graduateName = cleanName(String(graduate.name ?? ""));
  const sellerName = cleanName(String(seller.name ?? ""));
  const graduatePhone = cleanPhone(String(graduate.phone ?? ""));
  const sellerPhoneRaw = String(seller.phone ?? "").trim();
  const sellerPhone = sellerPhoneRaw ? cleanPhone(sellerPhoneRaw) : "";
  const email = cleanEmail(String(graduate.email ?? ""));
  const course = cleanName(String(graduate.course ?? ""));
  const institution = cleanName(String(graduate.institution ?? ""));
  const address = cleanName(String(graduate.address ?? ""), 120);
  const city = cleanName(String(graduate.city ?? ""), 60);
  const uf = cleanUf(String(graduate.state ?? ""));
  const ceremonyOn = cleanOptionalDate(String(graduate.ceremonyOn ?? ""));
  if (
    !graduateName ||
    !sellerName ||
    !graduatePhone ||
    sellerPhone === null ||
    email === null ||
    !course ||
    !institution ||
    !address ||
    !city ||
    !uf ||
    ceremonyOn === null
  ) {
    return fail("Os dados do formando ou do vendedor não entraram no ZIP.");
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 5) {
    return fail("O contrato precisa ter de 1 a 5 itens.");
  }
  const items: ZipRequest["items"] = [];
  const seen = new Set<string>();
  for (const raw of body.items) {
    if (!raw || typeof raw !== "object") return fail("Um item do contrato está incompleto.");
    const item = raw as Record<string, unknown>;
    const kind = String(item.kind ?? "");
    if (!isItemKind(kind) || seen.has(kind)) return fail("Os itens do contrato não fecham.");
    seen.add(kind);
    const stageRaw = String(item.stage ?? "");
    if (!isStage(stageRaw)) return fail("A etapa de um item não está válida.");
    const qty = cleanQty(Number(item.qty));
    const unitPrice = cleanMoney(Number(item.unitPrice));
    if (qty === null || unitPrice === null) return fail(`O valor de ${PRODUCTS[kind].label} não está válido.`);
    const link = cleanDropbox(String(item.dropboxUrl ?? ""));
    if (!link.ok) return fail(`${PRODUCTS[kind].label}: ${link.message}`);
    items.push({
      kind,
      qty,
      unitPrice,
      details: cleanText(String(item.details ?? ""), 280),
      dropboxUrl: link.url,
      fileName: typeof item.fileName === "string" ? cleanText(item.fileName, 120) : "",
      stage: stageRaw,
    });
  }
  const digital = body.digital === true;
  const digitalPrice = digital ? cleanMoney(Number(body.digitalPrice ?? 0)) : 0;
  if (digitalPrice === null) return fail("O preço do arquivo digital não está válido.");
  const gross = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0) + digitalPrice;
  if (discount > gross) return fail("O desconto não pode passar do valor dos itens.");
  const clauses = Array.isArray(body.clauses)
    ? body.clauses
        .filter((item): item is string => typeof item === "string")
        .map((item) => cleanText(item, 400))
        .filter(Boolean)
        .slice(0, 20)
    : undefined;
  return {
    ok: true,
    value: {
      number: String(body.number),
      createdOn,
      deadline,
      payment,
      installments,
      discount,
      notes: cleanText(String(body.notes ?? ""), 800),
      clause: cleanText(String(body.clause ?? ""), 800),
      clauses,
      digital,
      digitalPrice,
      signatureGraduate,
      signatureSeller,
      graduate: {
        name: graduateName,
        phone: graduatePhone,
        email,
        course,
        institution,
        className: cleanText(String(graduate.className ?? ""), 40),
        ceremonyOn,
        address,
        city,
        state: uf,
      },
      seller: { name: sellerName, phone: sellerPhone },
      items,
    },
  };
}
