import { describe, expect, it } from "vitest";
import {
  applyComeCotas,
  comeCotasRate,
  dividendIrrf,
  foreignDividendTax,
  foreignGainTax,
  irMensal,
  irpfm,
  irpfmRate,
  itcmdEstimate,
  lciRate,
  nominalFromReal,
  realFromNominal,
  regressiveFixedIncomeRate,
  stockGainTax,
  vgblIof,
} from "./tax.ts";

describe("Lei 15.270/2025 — redução mensal", () => {
  it("zera o IR até R$ 5.000 e aplica a redução linear até R$ 7.350", () => {
    expect(irMensal(5000, 0, 50, 1, true)).toBe(0);
    expect(irMensal(6000, 0, 50, 1, true)).toBeCloseTo(394.54, 2);
    expect(irMensal(7350, 0, 50, 1, true)).toBeGreaterThan(0);
    const tax7350 = irMensal(7350, 0, 50, 1, true);
    const base = 7350 - 607.2;
    const bruto = base * 0.275 - 908.73;
    expect(tax7350).toBeCloseTo(bruto, 2);
  });

  it("não inclui a MP 1.303: renda fixa longa continua em 15%", () => {
    expect(regressiveFixedIncomeRate(721)).toBe(0.15);
    expect(regressiveFixedIncomeRate(100)).toBe(0.225);
  });
});

describe("IRPFM", () => {
  it("fica em 0% até R$ 600 mil, 5% em R$ 900 mil e 10% a partir de R$ 1,2 milhão", () => {
    expect(irpfmRate(600_000)).toBe(0);
    expect(irpfmRate(900_000)).toBeCloseTo(0.05, 10);
    expect(irpfmRate(1_200_000)).toBe(0.1);
    expect(irpfmRate(2_000_000)).toBe(0.1);
  });

  it("só cobra a diferença quando o IR já pago fica abaixo do mínimo", () => {
    const low = irpfm({ totalIncome: 900_000, includedIncome: 900_000, irAlreadyPaid: 20_000 });
    expect(low.triggered).toBe(true);
    expect(low.rate).toBeCloseTo(0.05, 10);
    expect(low.due).toBeCloseTo(25_000, 6);

    const covered = irpfm({ totalIncome: 900_000, includedIncome: 900_000, irAlreadyPaid: 80_000 });
    expect(covered.due).toBe(0);
  });

  it("não dispara com renda total de R$ 600 mil e ignora base excluída", () => {
    expect(irpfm({ totalIncome: 600_000, includedIncome: 600_000, irAlreadyPaid: 0 }).due).toBe(0);
    const mixed = irpfm({ totalIncome: 900_000, includedIncome: 400_000, irAlreadyPaid: 0 });
    expect(mixed.rate).toBe(0);
    expect(mixed.due).toBe(0);
  });
});

describe("Lei 15.588/2026", () => {
  it("tributa LCI/LCA novos em 5% e mantém papéis até 2026 isentos", () => {
    expect(lciRate(false)).toBe(0.05);
    expect(lciRate(true)).toBe(0);
  });
});

describe("Lei 14.754/2023 — ETFs no exterior", () => {
  it("cobra 15% sobre o ganho em reais, sem isenção de R$ 35 mil", () => {
    expect(foreignGainTax(10_000)).toBe(1500);
    expect(foreignGainTax(40_000)).toBe(6000);
  });

  it("compensa só 15 pontos da retenção americana de 30% no dividendo", () => {
    const tax = foreignDividendTax(1000);
    expect(tax.usWithholding).toBe(300);
    expect(tax.brTaxOnDividend).toBe(150);
    expect(tax.credit).toBe(150);
    expect(tax.extraLost).toBe(150);
    expect(tax.netDividendTax).toBe(300);
  });
});

describe("ações, dividendos, come-cotas, IOF e ITCMD", () => {
  it("isenta vendas de ações até R$ 20 mil e cobra 15% acima disso", () => {
    expect(stockGainTax(20_000, 4_000)).toBe(0);
    expect(stockGainTax(20_000.01, 4_000)).toBeCloseTo(600, 6);
  });

  it("retém 10% só quando a mesma empresa paga mais de R$ 50 mil no mês", () => {
    expect(dividendIrrf(50_000)).toBe(0);
    expect(dividendIrrf(50_000.01)).toBeCloseTo(5000.001, 6);
  });

  it("aplica come-cotas de 15% no fundo de prazo longo", () => {
    expect(comeCotasRate(true)).toBe(0.15);
    expect(comeCotasRate(false)).toBe(0.2);
    expect(applyComeCotas(120_000, 100_000, true)).toEqual({ balance: 117_000, tax: 3_000 });
  });

  it("cobra 5% de IOF só sobre o aporte anual de VGBL acima de R$ 600 mil", () => {
    expect(vgblIof(600_000)).toBe(0);
    expect(vgblIof(700_000)).toBe(5_000);
  });

  it("estima ITCMD pelo teto de 8%", () => {
    expect(itcmdEstimate(100_000).ceilingTax).toBe(8_000);
  });
});

describe("rendimento real versus nominal", () => {
  it("converte real para nominal sem descontar o IPCA do rendimento real", () => {
    expect(nominalFromReal(0.109, 0.04)).toBeCloseTo(0.15336, 8);
    expect(realFromNominal(0.1, 0.04, 0.002)).toBeCloseTo(0.055576923, 8);
    expect(realFromNominal(0.109, 0.04)).not.toBeCloseTo(0.109, 3);
  });
});
