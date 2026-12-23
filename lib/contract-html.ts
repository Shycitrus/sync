import { CLAUSES, PAYMENTS, PRODUCTS, STAGES, STUDIO, osNumber, paymentPhrase } from "@/lib/catalog";
import { formatDay, formatMoney } from "@/lib/format";
import { isSignature } from "@/lib/signature";
import { itemTotal, saleGross, saleTotal } from "@/lib/totals";
import type { ItemKind, Payment, Stage } from "@/lib/types";

export type ContractFile = {
  number: string;
  createdOn: string;
  deadline: string;
  payment: Payment;
  installments: number;
  discount: number;
  notes: string;
  clause: string;
  signatureGraduate: string;
  signatureSeller: string;
  clauses?: string[];
  digital?: boolean;
  digitalPrice?: number;
  graduate: {
    name: string;
    phone: string;
    email: string;
    course: string;
    institution: string;
    className: string;
    ceremonyOn: string;
    address: string;
    city: string;
    state: string;
  };
  seller: { name: string; phone: string };
  items: {
    kind: ItemKind;
    qty: number;
    unitPrice: number;
    details: string;
    dropboxUrl: string;
    fileName?: string;
    stage: Stage;
  }[];
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function block(value: string, empty: string): string {
  const text = value.trim();
  if (!text) return `<p class="muted">${escapeHtml(empty)}</p>`;
  return text
    .split(/\n{2,}/)
    .map((part) => `<p>${escapeHtml(part).replaceAll("\n", "<br>")}</p>`)
    .join("");
}

function signature(label: string, name: string, dataUrl: string): string {
  const image = isSignature(dataUrl)
    ? `<img alt="Assinatura de ${escapeHtml(name)}" src="${dataUrl}" />`
    : `<span class="line"></span>`;
  return `<div class="sign"><p class="muted">${escapeHtml(label)}</p>${image}<strong>${escapeHtml(name)}</strong></div>`;
}

export function contractHtml(file: ContractFile): string {
  const gross = saleGross(file);
  const total = saleTotal(file);
  const clauses = file.clauses && file.clauses.length > 0 ? file.clauses : CLAUSES;
  const rows = file.items
    .map((item) => {
      const product = PRODUCTS[item.kind];
      const notes = [
        item.details || product.blurb,
        item.fileName ? `Arquivo enviado: ${item.fileName}` : "",
        item.dropboxUrl ? "Link do Dropbox informado. O arquivo segue nesta pasta." : "Aguardando o link do Dropbox.",
      ].filter(Boolean);
      return `<tr>
        <td>${escapeHtml(osNumber(file.number, item.kind))}<br><span class="muted">${escapeHtml(STAGES[item.stage].label)}</span></td>
        <td><strong>${escapeHtml(product.label)}</strong><br><span class="muted">${notes.map((note) => escapeHtml(note)).join("<br>")}</span></td>
        <td>${item.qty}</td>
        <td>${escapeHtml(formatMoney(item.unitPrice))}</td>
        <td>${escapeHtml(formatMoney(itemTotal(item)))}</td>
      </tr>`;
    })
    .join("");
  const digitalRow =
    file.digital && typeof file.digitalPrice === "number"
      ? `<tr>
        <td>Digital</td>
        <td><strong>Arquivo digital</strong><br><span class="muted">Marcação na venda. Não entra na fila de produção.</span></td>
        <td>1</td>
        <td>${escapeHtml(formatMoney(file.digitalPrice))}</td>
        <td>${escapeHtml(formatMoney(file.digitalPrice))}</td>
      </tr>`
      : "";

  const graduateLine = [
    file.graduate.course,
    file.graduate.institution,
    file.graduate.className,
  ]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Ordem de serviço ${escapeHtml(file.number)}</title>
  <style>
    body { margin: 0; font-family: Georgia, "Iowan Old Style", serif; color: #1c2420; background: #fff; }
    main { max-width: 760px; margin: 0 auto; padding: 32px 28px 48px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 28px 0 8px; }
    p { margin: 0 0 8px; line-height: 1.45; }
    .muted { color: #5c675f; font-size: 13px; }
    .top { display: flex; justify-content: space-between; gap: 24px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { text-align: left; vertical-align: top; border-bottom: 1px solid #ddd8cc; padding: 8px 6px; font-size: 14px; }
    th { font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; color: #5c675f; }
    .money { margin-top: 12px; text-align: right; }
    ol { padding-left: 18px; }
    li { margin: 0 0 8px; line-height: 1.45; }
    .signs { display: flex; gap: 32px; margin-top: 12px; }
    .sign { flex: 1; }
    .sign img { display: block; height: 72px; max-width: 100%; object-fit: contain; object-position: left center; }
    .line { display: block; height: 72px; border-bottom: 1px solid #1c2420; }
    .foot { margin-top: 28px; }
  </style>
</head>
<body>
  <main>
    <div class="top">
      <div>
        <p class="muted">${escapeHtml([STUDIO.legal, STUDIO.document].filter(Boolean).join(" · "))}</p>
        <h1>Contrato e ordem de serviço</h1>
        <p class="muted">${escapeHtml([`${STUDIO.city}/${STUDIO.state}`, STUDIO.phone].filter(Boolean).join(" · "))}</p>
      </div>
      <div>
        <p><strong>${escapeHtml(file.number)}</strong></p>
        <p class="muted">Fechado em ${escapeHtml(formatDay(file.createdOn))}</p>
        <p class="muted">Prazo ${escapeHtml(formatDay(file.deadline))}</p>
      </div>
    </div>
    <h2>Contratante</h2>
    <p><strong>${escapeHtml(file.graduate.name)}</strong></p>
    <p>${escapeHtml(graduateLine || "Formatura")}</p>
    <p>${escapeHtml(file.graduate.address)} · ${escapeHtml(file.graduate.city)}/${escapeHtml(file.graduate.state)}</p>
    <p class="muted">${escapeHtml(file.graduate.phone)}${file.graduate.email ? ` · ${escapeHtml(file.graduate.email)}` : ""}</p>
    <p class="muted">Colação ${escapeHtml(formatDay(file.graduate.ceremonyOn))}</p>
    <h2>Vendedor da visita</h2>
    <p>${escapeHtml(file.seller.phone ? `${file.seller.name} · ${file.seller.phone}` : file.seller.name)}</p>
    <h2>Itens</h2>
    <table>
      <thead>
        <tr><th>OS</th><th>Item</th><th>Qtd.</th><th>Preço</th><th>Total</th></tr>
      </thead>
      <tbody>${rows}${digitalRow}</tbody>
    </table>
    <div class="money">
      <p>Itens ${escapeHtml(formatMoney(gross))}</p>
      ${file.discount > 0 ? `<p>Desconto ${escapeHtml(formatMoney(file.discount))}</p>` : ""}
      <p><strong>Total ${escapeHtml(formatMoney(total))}</strong></p>
      <p class="muted">${escapeHtml(paymentPhrase(file.payment, file.installments))} · ${escapeHtml(PAYMENTS[file.payment])}</p>
    </div>
    <h2>Combinação desta venda</h2>
    ${block(file.notes, "Sem observação da visita.")}
    ${block(file.clause, "Sem combinação extra.")}
    <h2>Condições</h2>
    <ol>
      ${clauses.map((clause) => `<li>${escapeHtml(clause)}</li>`).join("")}
    </ol>
    <h2>Assinaturas</h2>
    <div class="signs">
      ${signature("Contratante", file.graduate.name, file.signatureGraduate)}
      ${signature("Vendedor", file.seller.name, file.signatureSeller)}
    </div>
    <p class="foot muted">Minuta da operação da ${escapeHtml(STUDIO.trade)}. Este arquivo acompanha os materiais de cada item no ZIP da ordem de serviço. Revise o texto com o jurídico de vocês antes de usar com cliente.</p>
  </main>
</body>
</html>`;
}
