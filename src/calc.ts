import {
  ASSET_BY_ID,
  ASSETS,
  ETF_DIVIDEND_YIELD,
  activeAllocations,
  bucketAnnualNominal,
  defaultAllocation,
  etfTicker,
  isEtf,
  isPension,
  isProgressive,
  isVgbl,
  weightedRealReturn,
  type Allocation,
  type AssetId,
  type EtfScenario,
  type RetMode,
} from "./portfolio.ts";
import {
  applyComeCotas,
  dividendIrrf,
  foreignDividendTax,
  irMensal,
  irpfm,
  isComeCotasMonth,
  itcmdEstimate,
  monthlyFromAnnual,
  stockGainTax,
  vgblIof,
} from "./tax.ts";

export type { Allocation, AssetId, EtfScenario, RetMode };
export { irMensal } from "./tax.ts";
export { ASSETS, PRESETS } from "./portfolio.ts";

export type Veh = AssetId;

export const VEH_OPTIONS: { value: Veh; label: string }[] = ASSETS.map((asset) => ({
  value: asset.id,
  label: asset.label,
}));

export const DEFAULT_RATE: Record<AssetId, number> = Object.fromEntries(
  ASSETS.map((asset) => [asset.id, asset.defaultRate]),
) as Record<AssetId, number>;

export const DEFAULT_FEE: Record<AssetId, number> = Object.fromEntries(
  ASSETS.map((asset) => [asset.id, asset.defaultFee]),
) as Record<AssetId, number>;

export function parseNum(s: string): number {
  let t = s.replace(/R\$|\s|%/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = parseFloat(t);
  return isFinite(n) ? n : 0;
}

export interface YearRow {
  age: number;
  balReal: number;
  gReal: number;
  taxReal: number;
  netReal: number;
}

export interface BucketYear {
  id: AssetId;
  balReal: number;
  gReal: number;
  taxReal: number;
}

export interface PathResult {
  endReal: number;
  balRetNom: number;
  basisFracRet: number;
  rows: YearRow[];
  depletionAge: number | null;
  bucketRows: BucketYear[];
  irpfmAnnual: number;
  leftoverTaxable: number;
  leftoverPension: number;
}

interface BucketState {
  id: AssetId;
  B: number;
  basis: number;
  weight: number;
  im: number;
  feem: number;
  rate: number;
}

interface SimParams {
  A: number;
  R: number;
  E: number;
  N: number;
  pim: number;
  S: number;
  O: number;
  Oage: number;
  indexBrackets: boolean;
  ex65prev: boolean;
  simplified: boolean;
  buckets: {
    id: AssetId;
    weight: number;
    im: number;
    feem: number;
    rate: number;
  }[];
}

interface Withdrawal {
  g: number;
  tax: number;
  inssNet: number;
  irpfm: number;
  byBucket: { id: AssetId; g: number; tax: number }[];
}

function totalBalance(states: BucketState[]): number {
  return states.reduce((sum, s) => sum + Math.max(0, s.B), 0);
}

function gainFrac(s: BucketState): number {
  return s.B > 0 ? Math.max(0, 1 - s.basis / s.B) : 0;
}

function allocateGross(states: BucketState[], gross: number): number[] {
  const g = Array(states.length).fill(0);
  let left = Math.max(0, gross);
  const open = states.map((s, i) => (s.B > 1e-9 ? i : -1)).filter((i) => i >= 0);
  let guard = 0;
  while (left > 1e-8 && open.length > 0 && guard < 24) {
    guard += 1;
    const pool = open.reduce((sum, i) => sum + Math.max(0, states[i].B - g[i]), 0);
    if (pool <= 1e-9) break;
    let used = 0;
    for (const i of [...open]) {
      const room = Math.max(0, states[i].B - g[i]);
      const take = Math.min(room, left * (room / pool));
      g[i] += take;
      used += take;
      if (room - take <= 1e-8) {
        const idx = open.indexOf(i);
        if (idx >= 0) open.splice(idx, 1);
      }
    }
    left -= used;
    if (used <= 1e-10) break;
  }
  if (left > 1e-8) {
    const weights = states.map((s) => Math.max(0, s.weight));
    const wsum = weights.reduce((sum, w) => sum + w, 0) || states.length;
    for (let i = 0; i < states.length; i++) {
      g[i] += left * ((weights[i] || 1) / wsum);
    }
  }
  return g;
}

function exclusiveTax(
  s: BucketState,
  gross: number,
  kTax: number,
): { tax: number; included: number; excluded: number; divWht: number } {
  if (gross <= 0) return { tax: 0, included: 0, excluded: 0, divWht: 0 };
  const f = gainFrac(s);
  const gain = gross * f;
  if (s.id === "isento") return { tax: 0, included: 0, excluded: gain, divWht: 0 };
  if (s.id === "rf5") return { tax: gain * (s.rate / 100), included: 0, excluded: gain, divWht: 0 };
  if (s.id === "fiis") return { tax: gain * (s.rate / 100), included: 0, excluded: gain, divWht: 0 };
  if (s.id === "acoes") {
    const tax = stockGainTax(gross, gain, kTax);
    const monthlyDiv = Math.max(0, s.B) * monthlyFromAnnual(0.04);
    // Carteira diversificada: o teto de R$ 50 mil vale por empresa, então a retenção de 10% só aparece se cada pagadora passar desse valor.
    const perCompany = monthlyDiv / 10;
    const divWht = dividendIrrf(perCompany, kTax) * 10;
    return { tax: tax + divWht, included: gain + monthlyDiv, excluded: 0, divWht };
  }
  if (isEtf(s.id)) return { tax: gain * 0.15, included: gain, excluded: 0, divWht: 0 };
  if (s.id === "pgbl_reg") return { tax: gross * (s.rate / 100), included: gross, excluded: 0, divWht: 0 };
  if (s.id === "fundos") {
    const extra = Math.max(0, s.rate / 100 - 0.15);
    return { tax: gain * extra, included: gain, excluded: 0, divWht: 0 };
  }
  return { tax: gross * f * (s.rate / 100), included: gain, excluded: 0, divWht: 0 };
}

function solveWithdrawal(
  p: SimParams,
  states: BucketState[],
  need: number,
  inss: number,
  age: number,
  kTax: number,
): Withdrawal {
  const inssTax = irMensal(inss, inss, age, kTax, p.simplified);
  const inssNet = inss - inssTax;
  const bal = totalBalance(states);
  const empty = states.map((s) => ({ id: s.id, g: 0, tax: 0 }));
  if (bal <= 0) return { g: 0, tax: 0, inssNet, irpfm: 0, byBucket: empty };

  const only = states.length === 1 ? states[0] : null;
  if (only && !isProgressive(only.id)) {
    const needP = Math.max(0, need - inssNet);
    const f = gainFrac(only);
    let r = 0;
    if (only.id === "pgbl_reg") r = only.rate / 100;
    else if (only.id === "isento") r = 0;
    else if (only.id === "fundos") r = Math.max(0, only.rate / 100 - 0.15) * f;
    else if (only.id === "acoes") r = grossStockRate(only, f, kTax);
    else r = (only.rate / 100) * f;
    const g = needP / (1 - Math.min(r, 0.99));
    const taxed = exclusiveTax(only, g, kTax);
    const annualIncluded = (inss + taxed.included) * 12;
    const annualTotal = (inss + taxed.included + taxed.excluded) * 12;
    const irpfmMonth =
      irpfm({
        totalIncome: annualTotal,
        includedIncome: annualIncluded,
        irAlreadyPaid: (inssTax + taxed.tax) * 12,
        dividendWithholding: taxed.divWht * 12,
      }).due / 12;
    if (irpfmMonth <= 1e-9) {
      return {
        g,
        tax: taxed.tax,
        inssNet,
        irpfm: 0,
        byBucket: [{ id: only.id, g, tax: taxed.tax }],
      };
    }
  }

  const evalGross = (gross: number) => {
    const takes = allocateGross(states, gross);
    let exclusive = 0;
    let progTaxable = 0;
    let includedMonth = inss;
    let excludedMonth = 0;
    let divWht = 0;
    const byBucket = states.map((s, i) => {
      const g = takes[i];
      if (isProgressive(s.id)) {
        const taxable = s.id === "pgbl_prog" ? g : g * gainFrac(s);
        progTaxable += taxable;
        includedMonth += taxable;
        return { id: s.id, g, tax: 0 };
      }
      const t = exclusiveTax(s, g, kTax);
      exclusive += t.tax;
      includedMonth += t.included;
      excludedMonth += t.excluded;
      divWht += t.divWht;
      return { id: s.id, g, tax: t.tax };
    });
    const eligible = inss + (p.ex65prev ? progTaxable : 0);
    const progTaxTotal = irMensal(inss + progTaxable, eligible, age, kTax, p.simplified);
    const progTax = Math.max(0, progTaxTotal - inssTax);
    for (const row of byBucket) {
      if (!isProgressive(row.id) || progTaxable <= 0) continue;
      const state = states.find((s) => s.id === row.id);
      const taxable = row.id === "pgbl_prog" ? row.g : row.g * gainFrac(state!);
      row.tax = progTax * (taxable / progTaxable);
    }
    const irPaidMonth = inssTax + exclusive + progTax;
    const irpfmMonth =
      irpfm({
        totalIncome: (includedMonth + excludedMonth) * 12,
        includedIncome: includedMonth * 12,
        irAlreadyPaid: irPaidMonth * 12,
        dividendWithholding: divWht * 12,
      }).due / 12;
    const tax = exclusive + progTax + irpfmMonth;
    const g = takes.reduce((sum, v) => sum + v, 0);
    return { g, tax, net: inssNet + g - tax, irpfm: irpfmMonth, byBucket };
  };

  if (evalGross(0).net >= need) return { g: 0, tax: 0, inssNet, irpfm: 0, byBucket: empty };
  let lo = 0;
  let hi = Math.max(need * 3 + 100, need - inssNet + 100, bal);
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (evalGross(m).net < need) lo = m;
    else hi = m;
  }
  const done = evalGross(hi);
  return { g: done.g, tax: done.tax, inssNet, irpfm: done.irpfm, byBucket: done.byBucket };
}

function grossStockRate(s: BucketState, f: number, kTax: number): number {
  if (s.B <= 20_000 * kTax) return 0;
  return 0.15 * f;
}

function applyForeignDividendDrag(s: BucketState): void {
  const ticker = etfTicker(s.id);
  if (!ticker || s.B <= 0) return;
  const grossDiv = s.B * monthlyFromAnnual(ETF_DIVIDEND_YIELD[ticker]);
  s.B -= foreignDividendTax(grossDiv).extraLost;
}

function applyComeCotasIfNeeded(states: BucketState[], monthIndex: number): void {
  if (!isComeCotasMonth(monthIndex)) return;
  for (const s of states) {
    if (s.id !== "fundos" || s.B <= 0) continue;
    s.B = applyComeCotas(s.B, s.basis, true).balance;
  }
}

export function simulate(p: SimParams, contrib: number, startBal?: number, startBasisFrac?: number): PathResult {
  const months = Math.max(0, Math.round((p.E - p.A) * 12));
  const acc = Math.max(0, Math.round((p.R - p.A) * 12));
  const states: BucketState[] = p.buckets.map((b) => ({
    id: b.id,
    B: p.S * b.weight,
    basis: p.S * b.weight,
    weight: b.weight,
    im: b.im,
    feem: b.feem,
    rate: b.rate,
  }));
  let balRetNom = acc === 0 ? p.S : 0;
  let basisFracRet = 1;
  const rows: YearRow[] = [];
  let depletionAge: number | null = null;
  let yr: YearRow | null = null;
  let lastBuckets: BucketYear[] = states.map((s) => ({
    id: s.id,
    balReal: s.B,
    gReal: 0,
    taxReal: 0,
  }));
  let irpfmAnnual = 0;

  for (let m = 0; m < months; m++) {
    const age = p.A + m / 12;
    const k = Math.pow(1 + p.pim, m);
    const kTax = p.indexBrackets ? k : 1;
    if (m === acc) {
      if (startBal !== undefined) {
        const frac = startBasisFrac ?? 1;
        for (const s of states) {
          s.B = startBal * s.weight;
          s.basis = s.B * frac;
        }
      }
      balRetNom = totalBalance(states);
      const basis = states.reduce((sum, s) => sum + s.basis, 0);
      basisFracRet = balRetNom > 0 ? basis / balRetNom : 1;
    }
    if (m % 12 === 0) {
      if (yr) rows.push(yr);
      yr = { age: Math.round(age), balReal: totalBalance(states) / k, gReal: 0, taxReal: 0, netReal: 0 };
    }

    if (m < acc) {
      let vgblAporteYear = 0;
      for (const s of states) {
        const add = contrib * k * s.weight;
        s.B = s.B * (1 + s.im) * s.feem + add;
        s.basis += add;
        if (isVgbl(s.id)) vgblAporteYear += add;
        applyForeignDividendDrag(s);
      }
      if (m % 12 === 11 && vgblAporteYear > 0) {
        const iof = vgblIof(vgblAporteYear * 12, kTax);
        if (iof > 0) {
          const pool = states.filter((s) => isVgbl(s.id)).reduce((sum, s) => sum + Math.max(0, s.B), 0);
          if (pool > 0) {
            for (const s of states) {
              if (isVgbl(s.id)) s.B -= iof * (Math.max(0, s.B) / pool);
            }
          }
        }
      }
      applyComeCotasIfNeeded(states, m);
    } else {
      const inss = age >= p.Oage ? p.O * k : 0;
      const w = solveWithdrawal(p, states, p.N * k, inss, age, kTax);
      for (const take of w.byBucket) {
        const s = states.find((row) => row.id === take.id);
        if (!s) continue;
        if (s.B > 0) s.basis *= Math.max(0, 1 - take.g / s.B);
        s.B -= take.g;
        s.B = s.B * (1 + s.im) * s.feem;
        applyForeignDividendDrag(s);
      }
      applyComeCotasIfNeeded(states, m);
      if (states.reduce((sum, s) => sum + s.B, 0) < 0 && depletionAge === null) {
        depletionAge = Math.floor(age + 1 / 12);
      }
      if (w.irpfm > 0) irpfmAnnual = Math.max(irpfmAnnual, w.irpfm * 12);
      if (yr && m % 12 === 0) {
        yr.gReal = w.g / k;
        yr.taxReal = w.tax / k;
        yr.netReal = (w.g - w.tax + w.inssNet) / k;
        lastBuckets = states.map((s) => {
          const hit = w.byBucket.find((t) => t.id === s.id);
          return { id: s.id, balReal: Math.max(0, s.B) / k, gReal: (hit?.g ?? 0) / k, taxReal: (hit?.tax ?? 0) / k };
        });
      }
    }
  }
  if (yr) rows.push(yr);
  const kEnd = Math.pow(1 + p.pim, months);
  const endBal = states.reduce((sum, s) => sum + s.B, 0);
  rows.push({ age: Math.round(p.E), balReal: Math.max(0, endBal) / kEnd, gReal: 0, taxReal: 0, netReal: 0 });
  const leftoverPension = states.filter((s) => isPension(s.id)).reduce((sum, s) => sum + Math.max(0, s.B), 0) / kEnd;
  const leftoverTaxable = states.filter((s) => !isPension(s.id)).reduce((sum, s) => sum + Math.max(0, s.B), 0) / kEnd;
  return {
    endReal: endBal / kEnd,
    balRetNom,
    basisFracRet,
    rows,
    depletionAge,
    bucketRows: lastBuckets,
    irpfmAnnual,
    leftoverTaxable,
    leftoverPension,
  };
}

export function solveContribution(p: SimParams): number {
  if (simulate(p, 0).endReal >= 0) return 0;
  let lo = 0;
  let hi = Math.max(1000, p.N * 2);
  for (let i = 0; i < 40 && simulate(p, hi).endReal < 0; i++) hi *= 2;
  for (let i = 0; i < 45; i++) {
    const m = (lo + hi) / 2;
    if (simulate(p, m).endReal < 0) lo = m;
    else hi = m;
  }
  return hi;
}

export function solveCapital(p: SimParams, basisFrac: number): number {
  let lo = 0;
  let hi = Math.max(1e5, p.N * 400);
  for (let i = 0; i < 40 && simulate(p, 0, hi, basisFrac).endReal < 0; i++) hi *= 2;
  for (let i = 0; i < 45; i++) {
    const m = (lo + hi) / 2;
    if (simulate(p, 0, m, basisFrac).endReal < 0) lo = m;
    else hi = m;
  }
  return hi;
}

export interface PlanInputs {
  idade: number;
  idadeApos: number;
  expectativa: number;
  renda: number;
  retMode: RetMode;
  retPct: number;
  ipcaPct: number;
  saldo: number;
  aporte: number;
  inss: number;
  inssIdade: number;
  veh: AssetId;
  ratePct: number;
  feePct: number;
  indexBrackets: boolean;
  ex65prev: boolean;
  simplified: boolean;
  allocations?: Allocation[];
  etfScenario?: EtfScenario;
}

export interface BucketPlan {
  id: AssetId;
  label: string;
  weight: number;
  realAnnual: number;
  withdrawReal: number;
  taxReal: number;
}

export interface Plan {
  A: number;
  R: number;
  E: number;
  annualNom: number;
  realAnnual: number;
  kRet: number;
  current: PathResult;
  cNeed: number;
  K: number;
  required: PathResult;
  enough: boolean;
  firstRet: YearRow | null;
  buckets: BucketPlan[];
  irpfmAnnual: number;
  vgblIofAnnual: number;
  itcmd: { ceilingRate: number; ceilingTax: number };
  leftoverReal: number;
}

export const SCENARIO_DEFAULTS: PlanInputs = {
  idade: 50,
  idadeApos: 60,
  expectativa: 85,
  renda: 8000,
  retMode: "anual",
  retPct: 10,
  ipcaPct: 4,
  saldo: 300000,
  aporte: 2000,
  inss: 3000,
  inssIdade: 65,
  veh: "rendafixa",
  ratePct: DEFAULT_RATE.rendafixa,
  feePct: DEFAULT_FEE.rendafixa,
  indexBrackets: true,
  ex65prev: true,
  simplified: true,
  allocations: [defaultAllocation("rendafixa", 100)],
  etfScenario: "realista",
};

function resolveAllocations(input: PlanInputs): Allocation[] {
  if (input.allocations && input.allocations.length > 0) return activeAllocations(input.allocations);
  const row = defaultAllocation(input.veh, 100, input.etfScenario ?? "realista");
  return [
    {
      ...row,
      retPct: input.retPct,
      ratePct: input.ratePct,
      feePct: input.feePct,
    },
  ];
}

export function computePlan(input: PlanInputs): Plan {
  const A = input.idade;
  const R = Math.max(A, input.idadeApos);
  const E = Math.max(R + 1, input.expectativa);
  const allocations = resolveAllocations(input);
  const pim = monthlyFromAnnual(input.ipcaPct / 100);
  const buckets = allocations.map((row) => {
    const conv = bucketAnnualNominal(row, input.retMode, input.ipcaPct);
    return {
      id: row.id,
      weight: row.weight / 100,
      im: monthlyFromAnnual(conv.annualNom),
      feem: Math.pow(1 - row.feePct / 100, 1 / 12),
      rate: row.ratePct,
    };
  });
  const p: SimParams = {
    A,
    R,
    E,
    N: input.renda,
    pim,
    S: input.saldo,
    O: input.inss,
    Oage: input.inssIdade,
    indexBrackets: input.indexBrackets,
    ex65prev: input.ex65prev,
    simplified: input.simplified,
    buckets,
  };
  const realAnnual = weightedRealReturn(allocations, input.retMode, input.ipcaPct);
  const annualNom =
    allocations.length === 1
      ? bucketAnnualNominal(allocations[0], input.retMode, input.ipcaPct).annualNom
      : (1 + realAnnual) * (1 + input.ipcaPct / 100) - 1;
  const kRet = Math.pow(1 + p.pim, Math.round((R - A) * 12));
  const current = simulate(p, input.aporte);
  const cNeed = R > A ? solveContribution(p) : 0;
  const needPath = simulate(p, cNeed);
  const basisFrac = cNeed > 0 ? needPath.basisFracRet : simulate(p, 0).basisFracRet;
  const K = cNeed > 0 ? needPath.balRetNom : solveCapital(p, basisFrac);
  const required = cNeed > 0 ? needPath : simulate(p, 0, K, basisFrac);
  const enough = current.endReal >= -1;
  const firstRet = required.rows.find((y) => y.age >= R && y.gReal > 0) ?? null;
  const bucketsOut: BucketPlan[] = allocations.map((row) => {
    const snap = required.bucketRows.find((b) => b.id === row.id);
    return {
      id: row.id,
      label: ASSET_BY_ID[row.id].shortLabel,
      weight: row.weight,
      realAnnual: bucketAnnualNominal(row, input.retMode, input.ipcaPct).realAnnual,
      withdrawReal: snap?.gReal ?? 0,
      taxReal: snap?.taxReal ?? 0,
    };
  });
  const vgblWeight = allocations.filter((a) => isVgbl(a.id)).reduce((s, a) => s + a.weight, 0) / 100;
  const leftoverReal = Math.max(0, current.endReal);
  return {
    A,
    R,
    E,
    annualNom,
    realAnnual,
    kRet,
    current,
    cNeed,
    K,
    required,
    enough,
    firstRet,
    buckets: bucketsOut,
    irpfmAnnual: required.irpfmAnnual,
    vgblIofAnnual: vgblIof(input.aporte * 12 * vgblWeight),
    itcmd: itcmdEstimate(Math.max(0, current.leftoverTaxable)),
    leftoverReal,
  };
}

export function planFromAllocations(base: PlanInputs, allocations: Allocation[]): Plan {
  return computePlan({ ...base, allocations });
}
