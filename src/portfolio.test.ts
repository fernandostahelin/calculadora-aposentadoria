import { describe, expect, it } from "vitest";
import {
  ETF_RETURNS,
  allocationTotal,
  applyEtfScenario,
  bucketAnnualNominal,
  defaultAllocation,
  globalMixReal,
  normalizeAllocations,
  presetAllocations,
  weightedRealReturn,
} from "./portfolio.ts";

describe("presets VOO / VEA / VWO", () => {
  it("usa as médias reais verificadas, sem tratar o número como nominal em dólar", () => {
    expect(ETF_RETURNS.VOO.realista.realAnnualPct).toBe(10.9);
    expect(ETF_RETURNS.VOO.pessimista.realAnnualPct).toBe(7.3);
    expect(ETF_RETURNS.VEA.realista.realAnnualPct).toBe(6.0);
    expect(ETF_RETURNS.VEA.pessimista.realAnnualPct).toBe(5.5);
    expect(ETF_RETURNS.VWO.realista.realAnnualPct).toBe(3.8);
    expect(ETF_RETURNS.VWO.pessimista.realAnnualPct).toBe(1.6);
  });

  it("não desconta o IPCA de novo do rendimento real do ETF", () => {
    const voo = defaultAllocation("etf_voo", 100, "realista");
    const conv = bucketAnnualNominal(voo, "anual", 4);
    expect(conv.realAnnual).toBeCloseTo(0.109, 10);
    expect(conv.annualNom).toBeCloseTo(1.109 * 1.04 - 1, 10);
    expect(conv.realAnnual).not.toBeCloseTo(0.109 - 0.04, 3);
    expect(conv.realAnnual).not.toBeCloseTo(1.109 / 1.04 - 1, 3);
  });

  it("troca realista e pessimista e monta o mix global 60/30/10", () => {
    const rows = applyEtfScenario(presetAllocations("global", "realista"), "pessimista");
    expect(rows.find((row) => row.id === "etf_voo")?.retPct).toBe(7.3);
    expect(rows.find((row) => row.id === "etf_vea")?.retPct).toBe(5.5);
    expect(rows.find((row) => row.id === "etf_vwo")?.retPct).toBe(1.6);
    expect(globalMixReal("realista")).toBeCloseTo(8.72, 10);
    expect(globalMixReal("pessimista")).toBeCloseTo(6.19, 10);
  });
});

describe("partição da carteira", () => {
  it("normaliza fatias para 100%", () => {
    const rows = normalizeAllocations([
      defaultAllocation("rendafixa", 30),
      defaultAllocation("etf_voo", 30),
    ]);
    expect(allocationTotal(rows)).toBeCloseTo(100, 10);
    expect(rows[0].weight).toBeCloseTo(50, 10);
  });

  it("o rendimento real ponderado de 100% VOO coincide com o próprio VOO", () => {
    const voo = [defaultAllocation("etf_voo", 100, "realista")];
    expect(weightedRealReturn(voo, "anual", 4)).toBeCloseTo(0.109, 10);
  });
});
