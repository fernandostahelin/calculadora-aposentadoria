export type Veh = "rendafixa" | "isento" | "vgbl_reg" | "pgbl_reg" | "vgbl_prog" | "pgbl_prog";
export type RetMode = "anual" | "mensal";

export const VEH_OPTIONS: { value: Veh; label: string }[] = [
  { value: "rendafixa", label: "Tesouro Direto / CDB (IR regressivo sobre o ganho)" },
  { value: "isento", label: "LCI / LCA (isento de IR para pessoa física)" },
  { value: "vgbl_reg", label: "VGBL – tabela regressiva (IR só sobre o ganho)" },
  { value: "pgbl_reg", label: "PGBL – tabela regressiva (IR sobre todo o resgate)" },
  { value: "vgbl_prog", label: "VGBL – tabela progressiva (IR só sobre o ganho)" },
  { value: "pgbl_prog", label: "PGBL – tabela progressiva (IR sobre todo o resgate)" },
];

export const DEFAULT_RATE: Record<Veh, number> = {
  rendafixa: 15,
  isento: 0,
  vgbl_reg: 10,
  pgbl_reg: 10,
  vgbl_prog: 0,
  pgbl_prog: 0,
};

export const DEFAULT_FEE: Record<Veh, number> = {
  rendafixa: 0.2,
  isento: 0,
  vgbl_reg: 0,
  pgbl_reg: 0,
  vgbl_prog: 0,
  pgbl_prog: 0,
};

// Tabela progressiva mensal 2026 (Receita Federal) — limite superior, alíquota, parcela a deduzir
const BRACKETS: [number, number, number][] = [
  [2428.8, 0, 0],
  [2826.65, 0.075, 182.16],
  [3751.05, 0.15, 394.16],
  [4664.68, 0.225, 675.49],
  [Infinity, 0.275, 908.73],
];
const EXEMPT_65 = 1903.98;
const SIMPLIFIED = 607.2;

export function parseNum(s: string): number {
  let t = s.replace(/R\$|\s|%/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = parseFloat(t);
  return isFinite(n) ? n : 0;
}

export interface P {
  A: number;
  R: number;
  E: number;
  N: number;
  im: number;
  feem: number;
  pim: number;
  S: number;
  c: number;
  O: number;
  Oage: number;
  veh: Veh;
  rate: number;
  indexBrackets: boolean;
  ex65prev: boolean;
  simplified: boolean;
}

// IR mensal pela tabela progressiva + redução da Lei 15.270/2025 + parcela isenta 65+
export function irMensal(
  income: number,
  exemptEligible: number,
  age: number,
  k: number,
  simplified: boolean,
): number {
  if (income <= 0) return 0;
  const ex = age >= 65 ? Math.min(EXEMPT_65 * k, exemptEligible, income) : 0;
  const R = income - ex;
  const base = Math.max(0, R - (simplified ? SIMPLIFIED * k : 0));
  let t = 0;
  for (const [lim, a, d] of BRACKETS) {
    if (base <= lim * k) {
      t = Math.max(0, base * a - d * k);
      break;
    }
  }
  let red = 0;
  if (R <= 5000 * k) red = t;
  else if (R <= 7350 * k) red = Math.max(0, 978.62 * k - 0.133145 * R);
  return t - Math.min(red, t);
}

interface Withdrawal {
  g: number;
  tax: number;
  inssNet: number;
}

function solveWithdrawal(
  p: P,
  need: number,
  inss: number,
  age: number,
  kTax: number,
  gainFrac: number,
): Withdrawal {
  if (p.veh === "pgbl_prog" || p.veh === "vgbl_prog") {
    const taxable = (g: number) => (p.veh === "pgbl_prog" ? g : g * gainFrac);
    const eligible = (g: number) => inss + (p.ex65prev ? taxable(g) : 0);
    const totalTax = (g: number) => irMensal(inss + taxable(g), eligible(g), age, kTax, p.simplified);
    const net = (g: number) => inss + g - totalTax(g);
    const inssTax = irMensal(inss, inss, age, kTax, p.simplified);
    if (net(0) >= need) return { g: 0, tax: 0, inssNet: inss - inssTax };
    let lo = 0,
      hi = need * 3 + 100;
    for (let i = 0; i < 50; i++) {
      const m = (lo + hi) / 2;
      if (net(m) < need) lo = m;
      else hi = m;
    }
    // atribui ao portfólio o IR incremental causado pelo resgate
    return { g: hi, tax: totalTax(hi) - inssTax, inssNet: inss - inssTax };
  }
  const inssNet = inss - irMensal(inss, inss, age, kTax, p.simplified);
  const needP = Math.max(0, need - inssNet);
  const share = p.veh === "pgbl_reg" ? 1 : p.veh === "isento" ? 0 : gainFrac;
  const r = (p.rate / 100) * share;
  const g = needP / (1 - Math.min(r, 0.99));
  return { g, tax: g - needP, inssNet };
}

export interface YearRow {
  age: number;
  balReal: number;
  gReal: number;
  taxReal: number;
  netReal: number;
}

export interface PathResult {
  endReal: number;
  balRetNom: number;
  basisFracRet: number;
  rows: YearRow[];
  depletionAge: number | null;
}

export function simulate(p: P, contrib: number, startBal?: number, startBasisFrac?: number): PathResult {
  const months = Math.max(0, Math.round((p.E - p.A) * 12));
  const acc = Math.max(0, Math.round((p.R - p.A) * 12));
  let B = p.S,
    basis = p.S;
  let balRetNom = acc === 0 ? p.S : 0,
    basisFracRet = 1;
  const rows: YearRow[] = [];
  let depletionAge: number | null = null;
  let yr: YearRow | null = null;
  for (let m = 0; m < months; m++) {
    const age = p.A + m / 12;
    const k = Math.pow(1 + p.pim, m);
    const kTax = p.indexBrackets ? k : 1;
    if (m === acc) {
      if (startBal !== undefined) {
        B = startBal;
        basis = startBal * (startBasisFrac ?? 1);
      }
      balRetNom = B;
      basisFracRet = B > 0 ? basis / B : 1;
    }
    if (m % 12 === 0) {
      if (yr) rows.push(yr);
      yr = { age: Math.round(age), balReal: Math.max(0, B) / k, gReal: 0, taxReal: 0, netReal: 0 };
    }
    if (m < acc) {
      B = B * (1 + p.im) * p.feem + contrib * k;
      basis += contrib * k;
    } else {
      const f = B > 0 ? Math.max(0, 1 - basis / B) : 0;
      const inss = age >= p.Oage ? p.O * k : 0;
      const w = solveWithdrawal(p, p.N * k, inss, age, kTax, f);
      if (B > 0) basis *= Math.max(0, 1 - w.g / B);
      B = (B - w.g) * (1 + p.im) * p.feem;
      if (B < 0 && depletionAge === null) depletionAge = Math.floor(age + 1 / 12);
      if (yr && m % 12 === 0) {
        yr.gReal = w.g / k;
        yr.taxReal = w.tax / k;
        yr.netReal = (w.g - w.tax + w.inssNet) / k;
      }
    }
  }
  if (yr) rows.push(yr);
  const kEnd = Math.pow(1 + p.pim, months);
  rows.push({ age: Math.round(p.E), balReal: Math.max(0, B) / kEnd, gReal: 0, taxReal: 0, netReal: 0 });
  return { endReal: B / kEnd, balRetNom, basisFracRet, rows, depletionAge };
}

export function solveContribution(p: P): number {
  if (simulate(p, 0).endReal >= 0) return 0;
  let lo = 0,
    hi = Math.max(1000, p.N * 2);
  for (let i = 0; i < 40 && simulate(p, hi).endReal < 0; i++) hi *= 2;
  for (let i = 0; i < 45; i++) {
    const m = (lo + hi) / 2;
    if (simulate(p, m).endReal < 0) lo = m;
    else hi = m;
  }
  return hi;
}

export function solveCapital(p: P, basisFrac: number): number {
  let lo = 0,
    hi = Math.max(1e5, p.N * 400);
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
  veh: Veh;
  ratePct: number;
  feePct: number;
  indexBrackets: boolean;
  ex65prev: boolean;
  simplified: boolean;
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
};

export function computePlan(input: PlanInputs): Plan {
  const A = input.idade;
  const R = Math.max(A, input.idadeApos);
  const E = Math.max(R + 1, input.expectativa);
  const retV = input.retPct / 100;
  const annualNom = input.retMode === "anual" ? retV : Math.pow(1 + retV, 12) - 1;
  const p: P = {
    A,
    R,
    E,
    N: input.renda,
    im: Math.pow(1 + annualNom, 1 / 12) - 1,
    feem: Math.pow(1 - input.feePct / 100, 1 / 12),
    pim: Math.pow(1 + input.ipcaPct / 100, 1 / 12) - 1,
    S: input.saldo,
    c: input.aporte,
    O: input.inss,
    Oage: input.inssIdade,
    veh: input.veh,
    rate: input.ratePct,
    indexBrackets: input.indexBrackets,
    ex65prev: input.ex65prev,
    simplified: input.simplified,
  };
  const realAnnual = ((1 + annualNom) * (1 - input.feePct / 100)) / (1 + input.ipcaPct / 100) - 1;
  const kRet = Math.pow(1 + p.pim, Math.round((R - A) * 12));
  const current = simulate(p, p.c);
  const cNeed = R > A ? solveContribution(p) : 0;
  const needPath = simulate(p, cNeed);
  const basisFrac = cNeed > 0 ? needPath.basisFracRet : simulate(p, 0).basisFracRet;
  const K = cNeed > 0 ? needPath.balRetNom : solveCapital(p, basisFrac);
  const required = cNeed > 0 ? needPath : simulate(p, 0, K, basisFrac);
  const enough = current.endReal >= -1;
  const firstRet = required.rows.find((y) => y.age >= R && y.gReal > 0) ?? null;
  return { A, R, E, annualNom, realAnnual, kRet, current, cNeed, K, required, enough, firstRet };
}
