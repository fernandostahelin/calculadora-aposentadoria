/** Regras de IR e encargos usados pela calculadora (Brasil, 2026/2027). */

export const IRPFM_TRIGGER = 600_000;
export const IRPFM_CAP_INCOME = 1_200_000;
export const IRPFM_CAP_RATE = 0.1;
export const LCI_NEW_RATE = 0.05;
export const FOREIGN_ETF_RATE = 0.15;
export const US_DIVIDEND_WHT = 0.3;
export const STOCK_SALE_EXEMPTION = 20_000;
export const STOCK_GAIN_RATE = 0.15;
export const FII_GAIN_RATE = 0.2;
export const DIVIDEND_IRRF_THRESHOLD = 50_000;
export const DIVIDEND_IRRF_RATE = 0.1;
export const VGBL_IOF_THRESHOLD = 600_000;
export const VGBL_IOF_RATE = 0.05;
export const COME_COTAS_LP = 0.15;
export const COME_COTAS_CP = 0.2;
export const ITCMD_CEILING = 0.08;

const BRACKETS: [number, number, number][] = [
  [2428.8, 0, 0],
  [2826.65, 0.075, 182.16],
  [3751.05, 0.15, 394.16],
  [4664.68, 0.225, 675.49],
  [Infinity, 0.275, 908.73],
];
const EXEMPT_65 = 1903.98;
const SIMPLIFIED = 607.2;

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

/** Redução anual equivalente da Lei 15.270/2025 (ajuste anual). */
export function irpfReductionAnnual(taxableIncome: number, taxBeforeReduction: number): number {
  if (taxableIncome <= 0 || taxBeforeReduction <= 0) return 0;
  let red = 0;
  if (taxableIncome <= 60_000) red = taxBeforeReduction;
  else if (taxableIncome <= 88_200) red = Math.max(0, 8429.73 - 0.095575 * taxableIncome);
  return Math.min(red, taxBeforeReduction);
}

/**
 * Alíquota do IRPFM (Lei 15.270/2025, art. 16-A).
 * 0% até R$ 600 mil; (REND/60.000) − 10 entre 600 mil e 1,2 milhão; 10% a partir daí.
 */
export function irpfmRate(rend: number): number {
  if (rend <= IRPFM_TRIGGER) return 0;
  if (rend >= IRPFM_CAP_INCOME) return IRPFM_CAP_RATE;
  return Math.max(0, rend / 60_000 - 10) / 100;
}

export interface IrpfmInput {
  /** Soma de todos os rendimentos do ano (gatilho dos R$ 600 mil). */
  totalIncome: number;
  /** Base do IRPFM após exclusões legais. */
  includedIncome: number;
  /** IR já pago/retido sobre a base incluída (progressivo, exclusivo, Lei 14.754). */
  irAlreadyPaid: number;
  /** Retenção de 10% sobre dividendos (art. 6º-A), creditável. */
  dividendWithholding?: number;
}

export interface IrpfmResult {
  triggered: boolean;
  rate: number;
  gross: number;
  due: number;
}

export function irpfm(input: IrpfmInput): IrpfmResult {
  const triggered = input.totalIncome > IRPFM_TRIGGER;
  if (!triggered || input.includedIncome <= 0) {
    return { triggered, rate: 0, gross: 0, due: 0 };
  }
  const rate = irpfmRate(input.includedIncome);
  const gross = rate * input.includedIncome;
  const due = Math.max(0, gross - input.irAlreadyPaid - (input.dividendWithholding ?? 0));
  return { triggered, rate, gross, due };
}

export function regressiveFixedIncomeRate(holdingDays: number): number {
  if (holdingDays <= 180) return 0.225;
  if (holdingDays <= 360) return 0.2;
  if (holdingDays <= 720) return 0.175;
  return 0.15;
}

export function regressivePensionRate(holdingYears: number): number {
  if (holdingYears <= 2) return 0.35;
  if (holdingYears <= 4) return 0.3;
  if (holdingYears <= 6) return 0.25;
  if (holdingYears <= 8) return 0.2;
  if (holdingYears <= 10) return 0.15;
  return 0.1;
}

export function comeCotasRate(longTerm: boolean): number {
  return longTerm ? COME_COTAS_LP : COME_COTAS_CP;
}

/** Come-cotas em maio e novembro: meses 4 e 10 no calendário da simulação (início em janeiro). */
export function isComeCotasMonth(monthIndex: number): boolean {
  const m = ((monthIndex % 12) + 12) % 12;
  return m === 4 || m === 10;
}

export function applyComeCotas(balance: number, basis: number, longTerm: boolean): { balance: number; tax: number } {
  const gain = Math.max(0, balance - basis);
  const tax = gain * comeCotasRate(longTerm);
  return { balance: balance - tax, tax };
}

export function lciRate(issuedOnOrBefore2026: boolean): number {
  return issuedOnOrBefore2026 ? 0 : LCI_NEW_RATE;
}

export function stockGainTax(saleAmount: number, gain: number, k = 1): number {
  if (saleAmount <= STOCK_SALE_EXEMPTION * k) return 0;
  return Math.max(0, gain) * STOCK_GAIN_RATE;
}

export function dividendIrrf(monthlyFromSameCompany: number, k = 1): number {
  if (monthlyFromSameCompany <= DIVIDEND_IRRF_THRESHOLD * k) return 0;
  return monthlyFromSameCompany * DIVIDEND_IRRF_RATE;
}

export function vgblIof(annualContribution: number, k = 1): number {
  const excess = Math.max(0, annualContribution - VGBL_IOF_THRESHOLD * k);
  return excess * VGBL_IOF_RATE;
}

export interface ForeignDividendTax {
  usWithholding: number;
  brTaxOnDividend: number;
  credit: number;
  extraLost: number;
  netDividendTax: number;
}

/** 30% retidos nos EUA; o Brasil cobra 15% e aceita crédito até esse limite. Os 15 p.p. extras se perdem. */
export function foreignDividendTax(grossDividend: number): ForeignDividendTax {
  const usWithholding = Math.max(0, grossDividend) * US_DIVIDEND_WHT;
  const brTaxOnDividend = Math.max(0, grossDividend) * FOREIGN_ETF_RATE;
  const credit = Math.min(usWithholding, brTaxOnDividend);
  const extraLost = Math.max(0, usWithholding - credit);
  return {
    usWithholding,
    brTaxOnDividend,
    credit,
    extraLost,
    netDividendTax: brTaxOnDividend - credit + usWithholding,
  };
}

export function foreignGainTax(gainBrl: number): number {
  return Math.max(0, gainBrl) * FOREIGN_ETF_RATE;
}

/** Estimativa ilustrativa de ITCMD pelo teto de 8% (a alíquota real depende do estado). */
export function itcmdEstimate(taxableEstate: number): { ceilingRate: number; ceilingTax: number } {
  const base = Math.max(0, taxableEstate);
  return { ceilingRate: ITCMD_CEILING, ceilingTax: base * ITCMD_CEILING };
}

export function monthlyFromAnnual(annual: number): number {
  return Math.pow(1 + annual, 1 / 12) - 1;
}

export function annualFromMonthly(monthly: number): number {
  return Math.pow(1 + monthly, 12) - 1;
}

/** Converte rendimento real (acima da inflação) em nominal, sem descontar o IPCA de novo. */
export function nominalFromReal(realAnnual: number, ipcaAnnual: number): number {
  return (1 + realAnnual) * (1 + ipcaAnnual) - 1;
}

export function realFromNominal(nominalAnnual: number, ipcaAnnual: number, feeAnnual = 0): number {
  return ((1 + nominalAnnual) * (1 - feeAnnual)) / (1 + ipcaAnnual) - 1;
}
