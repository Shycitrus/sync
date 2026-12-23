export type ItemKind =
  | "album"
  | "diploma"
  | "foto_tela"
  | "revista"
  | "album_estojo";

export type Stage = "venda" | "producao" | "conferencia" | "envio" | "entregue";

export type Payment = "pix" | "dinheiro" | "cartao" | "boleto";

export type Role = "admin" | "vendedor" | "operador";

export type PriceKey = ItemKind | "digital";

export type PriceTable = Partial<Record<PriceKey, number>>;

export type PriceBook = {
  all: PriceTable;
  users: Record<string, PriceTable>;
  settled: boolean;
};

export type Seller = {
  id: string;
  name: string;
  phone: string;
  role: Role;
  about?: string;
};

export type Visit = {
  id: string;
  sellerId: string;
  graduateId: string;
  name: string;
  on: string;
  note: string;
};

export type AlbumFormat = "305x235" | "355x265";
export type AlbumFit = "achatar" | "recortar";
export type CanvasFormat = "30x40" | "40x30";
export type CanvasFit = "recorte" | "escala";

export type MontagePhoto = {
  id: string;
  name: string;
};

export type MagazinePage =
  | { id: string; kind: "capa"; title: string; subtitle: string; line: string }
  | { id: string; kind: "texto"; title: string; body: string }
  | { id: string; kind: "foto"; photoId: string; caption: string };

export type TemplateSlot = { x: number; y: number; w: number; h: number };

export type MontageTemplate = {
  id: string;
  name: string;
  under: boolean;
  slots: TemplateSlot[];
};

export type Montage = {
  id: string;
  saleId: string;
  itemId: string;
  kind?: ItemKind;
  title?: string;
  photos: MontagePhoto[];
  excluded: string[];
  canvasFormat: CanvasFormat;
  canvasFit: CanvasFit;
  canvasPhotoId: string;
  cropX: number;
  cropY: number;
  pages: MagazinePage[];
  useTemplates: boolean;
  templates: MontageTemplate[];
  albumFormat: AlbumFormat;
  albumFit?: AlbumFit;
  published?: boolean;
  authorId?: string;
  publishedOn?: string;
  tags?: string[];
};

export type ProductionGroup = {
  id: string;
  name: string;
  month: string;
  itemIds: string[];
  manual: boolean;
};

export type Account = {
  id: string;
  sellerId: string;
  email: string;
};

export type Unit = {
  id: string;
  school: string;
  ceremonyOn: string;
};

export type Graduate = {
  id: string;
  contractNumber?: string;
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
  notes: string;
  fileName: string;
};

export type GraduateDraft = {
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
  notes: string;
};

export type SaleItem = {
  id: string;
  kind: ItemKind;
  qty: number;
  unitPrice: number;
  details: string;
  dropboxUrl: string;
  fileName?: string;
  stage: Stage;
  tracking: string;
  returnNote: string;
  updatedOn: string;
  tags?: string[];
};

export type Sale = {
  id: string;
  number: string;
  sellerId: string;
  graduateId: string;
  createdOn: string;
  deadline: string;
  payment: Payment;
  installments: number;
  discount: number;
  notes: string;
  clause: string;
  signatureGraduate: string;
  signatureSeller: string;
  digital: boolean;
  digitalPrice?: number;
  cancelled?: boolean;
  items: SaleItem[];
};

export type AlbumRecord = {
  id: string;
  unitId: string;
  graduateId: string;
  number: string;
  photoCount: number;
  className: string;
  saleId: string;
  status: "estoque" | "saida";
};

export type StockBatch = {
  id: string;
  number: string;
  sellerId: string;
  createdOn: string;
  status: "ativo" | "devolvido";
  albumIds: string[];
  note: string;
};

export type StockMovement = {
  id: string;
  albumId: string;
  batchId: string;
  kind: "saida" | "devolucao";
  on: string;
  actorId: string;
  note: string;
};

export type Installment = {
  id: string;
  saleId: string;
  number: number;
  dueOn: string;
  amountCents: number;
};

export type LedgerEntry = {
  id: string;
  saleId: string;
  installmentId: string;
  sellerId: string;
  kind: "pagamento" | "estorno";
  amountCents: number;
  on: string;
  actorId: string;
  note: string;
};

export type Settlement = {
  id: string;
  number: string;
  sellerId: string;
  createdOn: string;
  paidOn: string;
  status: "aberto" | "pago";
  note: string;
};

export type SettlementLine = {
  id: string;
  settlementId: string;
  entryId: string;
  amountCents: number;
};

export type TicketCategory = "produto" | "acessorio" | "entrega" | "pagamento" | "album" | "outro";

export type TicketStatus = "aberto" | "andamento" | "resolvido";

export type SupportTicket = {
  id: string;
  number: string;
  saleId: string;
  graduateId: string;
  category: TicketCategory;
  description: string;
  ownerId: string;
  openedOn: string;
  updatedOn: string;
  status: TicketStatus;
};

export type TicketEvent = {
  id: string;
  ticketId: string;
  on: string;
  actorId: string;
  note: string;
  status: TicketStatus;
};

export type State = {
  seq: number;
  saleSeq: number;
  sellers: Seller[];
  graduates: Graduate[];
  sales: Sale[];
  visits: Visit[];
  montages: Montage[];
  accounts: Account[];
  prices: PriceBook;
  clauses: string[];
  groups: ProductionGroup[];
  units?: Unit[];
  albums?: AlbumRecord[];
  stockBatches?: StockBatch[];
  stockMovements?: StockMovement[];
  installments?: Installment[];
  ledgerEntries?: LedgerEntry[];
  settlements?: Settlement[];
  settlementLines?: SettlementLine[];
  tickets?: SupportTicket[];
  ticketEvents?: TicketEvent[];
};

export type Result<T extends object = Record<string, never>> =
  | { ok: true; message: string; data: T }
  | { ok: false; message: string };

export type Focus = { type: "graduate"; id: string } | null;

export type UnitSaleInput = {
  sellerId: string;
  unitId: string;
  deadline: string;
  payment: Payment;
  installments: number;
  discount: number;
  notes: string;
  digital: boolean;
  digitalPrice: number;
  items: {
    kind: ItemKind;
    qty: number;
    unitPrice: number;
    details: string;
    dropboxUrl: string;
  }[];
  graduates: {
    graduateId: string;
    fileName: string;
    items: { kind: ItemKind; fileName: string }[];
  }[];
};

export type ContractPatch = {
  deadline: string;
  payment: Payment;
  installments: number;
  discount: number;
  notes: string;
  clause: string;
  signatureGraduate: string;
  signatureSeller: string;
  items: {
    id: string;
    qty: number;
    unitPrice: number;
    details: string;
    dropboxUrl: string;
    tracking: string;
  }[];
};
