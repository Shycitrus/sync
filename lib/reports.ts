import { isAlbum } from "@/lib/album";
import { contractOpen } from "@/lib/finance";
import { unitLabel } from "@/lib/lookup";
import type { State, Unit } from "@/lib/types";

export type UnitIndicator = {
  unit: Unit;
  label: string;
  graduates: number;
  contracts: number;
  cancelled: number;
  albums: number;
  openCents: number;
  tickets: number;
};

export const REPORT_FORMULAS = {
  graduates: "Formandos = cadastros da unidade, com a mesma escola e a mesma data de colação.",
  contracts: "Contratos = contratos não cancelados dos formandos da unidade.",
  cancelled: "Cancelados = contratos cancelados da unidade. Eles não entram em contratos nem em álbuns vendidos.",
  albums: "Álbuns vendidos = itens Álbum ou Álbum com estojo nos contratos não cancelados da unidade. Contrato cancelado não soma.",
  open: "Em aberto = saldo das parcelas dos contratos não cancelados da unidade, depois de pagamentos e estornos.",
  tickets: "Protocolos = atendimentos ligados aos contratos da unidade, inclusive os de contrato cancelado.",
} as const;

function unitSales(state: State, unit: Unit) {
  const graduateIds = new Set(
    state.graduates
      .filter((graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn)
      .map((graduate) => graduate.id),
  );
  return state.sales.filter((sale) => graduateIds.has(sale.graduateId));
}

export function unitIndicators(state: State, ownSellerId?: string): UnitIndicator[] {
  const units = state.units ?? [];
  return units.map((unit) => {
    const sales = unitSales(state, unit).filter((sale) => !ownSellerId || sale.sellerId === ownSellerId);
    const active = sales.filter((sale) => sale.cancelled !== true);
    const albums = active.reduce((sum, sale) => sum + sale.items.filter((item) => isAlbum(item.kind)).length, 0);
    const openCents = active.reduce(
      (sum, sale) => sum + contractOpen(sale.id, state.installments ?? [], state.ledgerEntries ?? []),
      0,
    );
    const saleIds = new Set(sales.map((sale) => sale.id));
    return {
      unit,
      label: unitLabel({ institution: unit.school, ceremonyOn: unit.ceremonyOn }),
      graduates: state.graduates.filter((graduate) => graduate.institution === unit.school && graduate.ceremonyOn === unit.ceremonyOn)
        .length,
      contracts: active.length,
      cancelled: sales.filter((sale) => sale.cancelled === true).length,
      albums,
      openCents,
      tickets: (state.tickets ?? []).filter((ticket) => saleIds.has(ticket.saleId)).length,
    };
  });
}

export function soldAlbumsOfUnit(state: State, unit: Unit): number {
  return unitIndicators(state).find((row) => row.unit.id === unit.id)?.albums ?? 0;
}
