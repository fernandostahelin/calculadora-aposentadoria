import { nominalFromReal, realFromNominal } from "./tax.ts";

export type AssetId =
  | "rendafixa"
  | "rf5"
  | "isento"
  | "fundos"
  | "etf_voo"
  | "etf_vea"
  | "etf_vwo"
  | "acoes"
  | "fiis"
  | "vgbl_reg"
  | "vgbl_prog"
  | "pgbl_reg"
  | "pgbl_prog";

export type RetKind = "nominal" | "real";
export type RetMode = "anual" | "mensal";
export type EtfScenario = "realista" | "pessimista";
export type EtfTicker = "VOO" | "VEA" | "VWO";

export interface AssetMeta {
  id: AssetId;
  label: string;
  shortLabel: string;
  group: "renda" | "exterior" | "bolsa" | "previdencia";
  defaultRate: number;
  defaultFee: number;
  defaultRetPct: number;
  defaultRetKind: RetKind;
  irpfm: "included" | "excluded";
  itcmdExempt: boolean;
  help: string;
}

export const ETF_RETURNS: Record<
  EtfTicker,
  Record<EtfScenario, { realAnnualPct: number; nominalUsdPct: number; monthlyRealPct: number; window: string }>
> = {
  VOO: {
    realista: { realAnnualPct: 10.9, nominalUsdPct: 14.64, monthlyRealPct: 0.866, window: "média real 10 anos" },
    pessimista: { realAnnualPct: 7.3, nominalUsdPct: 11.5, monthlyRealPct: 0.593, window: "média real 5 anos, inclui 2022" },
  },
  VEA: {
    realista: { realAnnualPct: 6.0, nominalUsdPct: 9.62, monthlyRealPct: 0.491, window: "média real 10 anos" },
    pessimista: { realAnnualPct: 5.5, nominalUsdPct: 9.57, monthlyRealPct: 0.446, window: "média real 5 anos" },
  },
  VWO: {
    realista: { realAnnualPct: 3.8, nominalUsdPct: 7.28, monthlyRealPct: 0.31, window: "média real 10 anos" },
    pessimista: { realAnnualPct: 1.6, nominalUsdPct: 5.52, monthlyRealPct: 0.132, window: "média real 5 anos" },
  },
};

export const ETF_DIVIDEND_YIELD: Record<EtfTicker, number> = {
  VOO: 0.0125,
  VEA: 0.03,
  VWO: 0.032,
};

export const ETF_SOURCE =
  "Vanguard NAV total return até 30/11/2026, dividendos reinvestidos, líquido de taxa do fundo, deflacionado pelo CPI-U dos EUA (3,37% a.a. em 10 anos; 3,87% a.a. em 5 anos).";

export const ASSETS: AssetMeta[] = [
  {
    id: "rendafixa",
    label: "Renda fixa tributada (CDB / Tesouro Direto) — IR de 22,5% a 15% só sobre o ganho",
    shortLabel: "Renda fixa tributada",
    group: "renda",
    defaultRate: 15,
    defaultFee: 0.2,
    defaultRetPct: 10,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: false,
    help: "CDB, Tesouro Direto e debêntures comuns. O imposto cai com o tempo: 22,5% até 180 dias, 15% depois de 2 anos. Incide só sobre o lucro, não sobre o valor que você aplicou.",
  },
  {
    id: "rf5",
    label: "LCI / LCA / CRI / CRA / LIG novos (a partir de 2027) — 5% de IR",
    shortLabel: "LCI/LCA novos (5% IR)",
    group: "renda",
    defaultRate: 5,
    defaultFee: 0,
    defaultRetPct: 9.5,
    defaultRetKind: "nominal",
    irpfm: "excluded",
    itcmdExempt: false,
    help: "Lei 15.588/2026: papéis emitidos a partir de 1º/01/2027 pagam 5% de IR. Continuam fora da base do imposto mínimo para altas rendas (IRPFM).",
  },
  {
    id: "isento",
    label: "Isentos de IR (debêntures incentivadas / LCI-LCA até 2026 / poupança) — 0%",
    shortLabel: "Isentos de IR (0%)",
    group: "renda",
    defaultRate: 0,
    defaultFee: 0,
    defaultRetPct: 9,
    defaultRetKind: "nominal",
    irpfm: "excluded",
    itcmdExempt: false,
    help: "Poupança e debêntures incentivadas seguem isentas. LCI/LCA/CRI/CRA emitidos e pagos até 31/12/2026 também continuam isentos.",
  },
  {
    id: "fundos",
    label: "Fundos com come-cotas (renda fixa / multimercado) — IR antecipado em maio e novembro",
    shortLabel: "Fundos com come-cotas",
    group: "renda",
    defaultRate: 15,
    defaultFee: 1,
    defaultRetPct: 10,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: false,
    help: "Come-cotas é a antecipação semestral de IR (15% em fundo de prazo longo, 20% no curto) em maio e novembro, inclusive em fundo fechado ou exclusivo.",
  },
  {
    id: "etf_voo",
    label: "ETF no exterior VOO (S&P 500, EUA) — 15% de IR no Brasil",
    shortLabel: "VOO (EUA)",
    group: "exterior",
    defaultRate: 15,
    defaultFee: 0,
    defaultRetPct: ETF_RETURNS.VOO.realista.realAnnualPct,
    defaultRetKind: "real",
    irpfm: "included",
    itcmdExempt: false,
    help: "Lei 14.754/2023: 15% sobre ganho e dividendo em reais, sem a antiga isenção de R$ 35 mil. Nos EUA já há 30% retidos no dividendo; o Brasil abate até 15%, e os 15 pontos extras se perdem.",
  },
  {
    id: "etf_vea",
    label: "ETF no exterior VEA (ações de países desenvolvidos fora dos EUA) — 15% de IR",
    shortLabel: "VEA (desenvolvidos)",
    group: "exterior",
    defaultRate: 15,
    defaultFee: 0,
    defaultRetPct: ETF_RETURNS.VEA.realista.realAnnualPct,
    defaultRetKind: "real",
    irpfm: "included",
    itcmdExempt: false,
    help: "Mesma regra dos outros ETFs no exterior: 15% no Brasil sobre o ganho em reais, informado na declaração anual.",
  },
  {
    id: "etf_vwo",
    label: "ETF no exterior VWO (ações de países emergentes) — 15% de IR",
    shortLabel: "VWO (emergentes)",
    group: "exterior",
    defaultRate: 15,
    defaultFee: 0,
    defaultRetPct: ETF_RETURNS.VWO.realista.realAnnualPct,
    defaultRetKind: "real",
    irpfm: "included",
    itcmdExempt: false,
    help: "Mesma regra dos outros ETFs no exterior: 15% no Brasil sobre o ganho em reais, informado na declaração anual.",
  },
  {
    id: "acoes",
    label: "Ações no Brasil — 15% sobre o ganho; vendas até R$ 20 mil/mês isentas",
    shortLabel: "Ações Brasil",
    group: "bolsa",
    defaultRate: 15,
    defaultFee: 0.03,
    defaultRetPct: 8,
    defaultRetKind: "real",
    irpfm: "included",
    itcmdExempt: false,
    help: "Ganho na venda paga 15%, salvo se as vendas do mês ficarem até R$ 20 mil. Dividendo acima de R$ 50 mil no mês, da mesma empresa, sofre 10% na fonte. Dividendos entram no IRPFM.",
  },
  {
    id: "fiis",
    label: "FIIs / Fiagro listados (100 cotistas ou mais) — rendimentos isentos, 20% no ganho da cota",
    shortLabel: "FIIs / Fiagro",
    group: "bolsa",
    defaultRate: 20,
    defaultFee: 0,
    defaultRetPct: 8,
    defaultRetKind: "nominal",
    irpfm: "excluded",
    itcmdExempt: false,
    help: "Rendimentos de FII/Fiagro listado com pelo menos 100 cotistas são isentos e ficam fora do IRPFM. A venda da cota com lucro paga 20%.",
  },
  {
    id: "vgbl_reg",
    label: "VGBL tabela regressiva — IR só sobre o ganho (10% após 10 anos)",
    shortLabel: "VGBL regressivo",
    group: "previdencia",
    defaultRate: 10,
    defaultFee: 0,
    defaultRetPct: 9,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: true,
    help: "A escolha entre regressiva e progressiva pode ser feita no resgate (Lei 14.803/2024). VGBL não é isento de IR, mas é isento de ITCMD (imposto sobre herança). Aporte acima de R$ 600 mil no ano paga 5% de IOF.",
  },
  {
    id: "vgbl_prog",
    label: "VGBL tabela progressiva — IR só sobre o ganho, somado à outra renda",
    shortLabel: "VGBL progressivo",
    group: "previdencia",
    defaultRate: 0,
    defaultFee: 0,
    defaultRetPct: 9,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: true,
    help: "O ganho entra na tabela mensal junto com o INSS e outras rendas tributáveis. Isento de ITCMD.",
  },
  {
    id: "pgbl_reg",
    label: "PGBL tabela regressiva — IR sobre todo o resgate (10% após 10 anos)",
    shortLabel: "PGBL regressivo",
    group: "previdencia",
    defaultRate: 10,
    defaultFee: 0,
    defaultRetPct: 9,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: true,
    help: "No PGBL o imposto cai sobre o valor inteiro resgatado, não só sobre o lucro, porque o aporte pôde ser abatido no IR. Isento de ITCMD. Sem IOF de VGBL.",
  },
  {
    id: "pgbl_prog",
    label: "PGBL tabela progressiva — IR sobre todo o resgate, somado à outra renda",
    shortLabel: "PGBL progressivo",
    group: "previdencia",
    defaultRate: 0,
    defaultFee: 0,
    defaultRetPct: 9,
    defaultRetKind: "nominal",
    irpfm: "included",
    itcmdExempt: true,
    help: "Todo o resgate entra na tabela mensal com o INSS. Isento de ITCMD.",
  },
];

export const ASSET_BY_ID: Record<AssetId, AssetMeta> = Object.fromEntries(ASSETS.map((a) => [a.id, a])) as Record<
  AssetId,
  AssetMeta
>;

export interface Allocation {
  id: AssetId;
  weight: number;
  retPct: number;
  retKind: RetKind;
  ratePct: number;
  feePct: number;
}

export function defaultAllocation(id: AssetId, weight = 100, etfScenario: EtfScenario = "realista"): Allocation {
  const meta = ASSET_BY_ID[id];
  const ticker = etfTicker(id);
  return {
    id,
    weight,
    retPct: ticker ? ETF_RETURNS[ticker][etfScenario].realAnnualPct : meta.defaultRetPct,
    retKind: meta.defaultRetKind,
    ratePct: meta.defaultRate,
    feePct: meta.defaultFee,
  };
}

export function etfTicker(id: AssetId): EtfTicker | null {
  if (id === "etf_voo") return "VOO";
  if (id === "etf_vea") return "VEA";
  if (id === "etf_vwo") return "VWO";
  return null;
}

export function isEtf(id: AssetId): boolean {
  return etfTicker(id) !== null;
}

export function isProgressive(id: AssetId): boolean {
  return id === "vgbl_prog" || id === "pgbl_prog";
}

export function isPension(id: AssetId): boolean {
  return id === "vgbl_reg" || id === "vgbl_prog" || id === "pgbl_reg" || id === "pgbl_prog";
}

export function isVgbl(id: AssetId): boolean {
  return id === "vgbl_reg" || id === "vgbl_prog";
}

export type PresetId = "rendafixa" | "balanceada" | "global" | "custom";

export const PRESETS: { id: PresetId; label: string; help: string }[] = [
  {
    id: "rendafixa",
    label: "100% renda fixa tributada",
    help: "Todo o patrimônio em CDB ou Tesouro Direto, como no cenário padrão.",
  },
  {
    id: "balanceada",
    label: "Carteira balanceada Brasil + ETFs",
    help: "Mistura renda fixa, isentos, FIIs, ações no Brasil e ETFs no exterior.",
  },
  {
    id: "global",
    label: "Global VOO / VEA / VWO",
    help: "60% VOO, 30% VEA e 10% VWO, com o cenário realista ou pessimista.",
  },
];

export function presetAllocations(preset: PresetId, etfScenario: EtfScenario): Allocation[] {
  if (preset === "balanceada") {
    return [
      defaultAllocation("rendafixa", 30, etfScenario),
      defaultAllocation("isento", 10, etfScenario),
      defaultAllocation("fiis", 15, etfScenario),
      defaultAllocation("acoes", 15, etfScenario),
      defaultAllocation("etf_voo", 18, etfScenario),
      defaultAllocation("etf_vea", 9, etfScenario),
      defaultAllocation("etf_vwo", 3, etfScenario),
    ];
  }
  if (preset === "global") {
    return [
      defaultAllocation("etf_voo", 60, etfScenario),
      defaultAllocation("etf_vea", 30, etfScenario),
      defaultAllocation("etf_vwo", 10, etfScenario),
    ];
  }
  return [defaultAllocation("rendafixa", 100, etfScenario)];
}

export function allocationTotal(allocations: Allocation[]): number {
  return allocations.reduce((sum, row) => sum + (Number.isFinite(row.weight) ? row.weight : 0), 0);
}

export function normalizeAllocations(allocations: Allocation[]): Allocation[] {
  const total = allocationTotal(allocations);
  if (total <= 0) return allocations.map((row) => ({ ...row, weight: 0 }));
  return allocations.map((row) => ({ ...row, weight: (row.weight / total) * 100 }));
}

export function applyEtfScenario(allocations: Allocation[], scenario: EtfScenario): Allocation[] {
  return allocations.map((row) => {
    const ticker = etfTicker(row.id);
    if (!ticker) return row;
    return { ...row, retPct: ETF_RETURNS[ticker][scenario].realAnnualPct, retKind: "real" };
  });
}

export function activeAllocations(allocations: Allocation[]): Allocation[] {
  const live = allocations.filter((row) => row.weight > 0);
  if (live.length === 0) return [defaultAllocation("rendafixa", 100)];
  const total = allocationTotal(live);
  if (Math.abs(total - 100) < 1e-9) return live;
  return normalizeAllocations(live);
}

export function bucketAnnualNominal(
  row: Allocation,
  retMode: RetMode,
  ipcaPct: number,
): { annualNom: number; realAnnual: number } {
  const raw = row.retPct / 100;
  const ipca = ipcaPct / 100;
  const fee = row.feePct / 100;
  if (row.retKind === "real") {
    const realAnnual = retMode === "mensal" ? Math.pow(1 + raw, 12) - 1 : raw;
    const afterFee = (1 + realAnnual) * (1 - fee) - 1;
    return { annualNom: nominalFromReal(afterFee, ipca), realAnnual: afterFee };
  }
  const annualNom = retMode === "mensal" ? Math.pow(1 + raw, 12) - 1 : raw;
  return { annualNom, realAnnual: realFromNominal(annualNom, ipca, fee) };
}

export function weightedRealReturn(allocations: Allocation[], retMode: RetMode, ipcaPct: number): number {
  const live = activeAllocations(allocations);
  const total = allocationTotal(live) || 1;
  return live.reduce((sum, row) => sum + (row.weight / total) * bucketAnnualNominal(row, retMode, ipcaPct).realAnnual, 0);
}

export function globalMixReal(scenario: EtfScenario): number {
  return (
    0.6 * ETF_RETURNS.VOO[scenario].realAnnualPct +
    0.3 * ETF_RETURNS.VEA[scenario].realAnnualPct +
    0.1 * ETF_RETURNS.VWO[scenario].realAnnualPct
  );
}
