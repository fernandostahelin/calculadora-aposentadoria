import { describe, expect, it } from "vitest";
import {
  computePlan,
  DEFAULT_FEE,
  DEFAULT_RATE,
  irMensal,
  parseNum,
  SCENARIO_DEFAULTS,
  VEH_OPTIONS,
} from "./calc.ts";
import { compact, money } from "./format.ts";
import { defaultAllocation, presetAllocations } from "./portfolio.ts";

describe("IR mensal 2026", () => {
  it("cobra R$ 394,54 sobre R$ 6.000 e zero sobre R$ 5.000", () => {
    // Idade abaixo de 65, desconto simplificado de R$ 607,20 e faixas sem correção (k = 1).
    // Base de R$ 6.000: 5.392,80 × 27,5% − 908,73 = 574,29; redução 978,62 − 0,133145 × 6.000 = 179,75.
    expect(irMensal(6000, 0, 50, 1, true)).toBeCloseTo(394.54, 2);
    expect(irMensal(5000, 0, 50, 1, true)).toBe(0);
  });
});

describe("cenário padrão", () => {
  const plan = computePlan(SCENARIO_DEFAULTS);

  it("pede cerca de R$ 1,1 milhão de capital e cerca de R$ 3.708 por mês", () => {
    const capitalHoje = plan.K / plan.kRet;
    expect(Math.round(capitalHoje)).toBe(1_102_267);
    expect(money(capitalHoje)).toBe("R$\u00a01.102.267");
    expect(compact(capitalHoje)).toBe("R$ 1,1 mi");
    expect(Math.round(plan.cNeed)).toBe(3708);
    expect(money(plan.cNeed)).toBe("R$\u00a03.708");
  });
});

describe("saldo na expectativa de vida", () => {
  it.each(VEH_OPTIONS)("$label termina perto de zero aos 85 anos",
    (option) => {
      const row = defaultAllocation(option.value, 100);
      const plan = computePlan({
        ...SCENARIO_DEFAULTS,
        veh: option.value,
        retPct: row.retPct,
        ratePct: DEFAULT_RATE[option.value],
        feePct: DEFAULT_FEE[option.value],
        allocations: [row],
      });
      const last = plan.required.rows[plan.required.rows.length - 1];
      expect(last?.age).toBe(85);
      expect(plan.required.depletionAge).toBeNull();
      expect(plan.required.endReal).toBeGreaterThanOrEqual(0);
      expect(plan.required.endReal).toBeCloseTo(0, 2);
    },
  );
});

describe("carteira particionada", () => {
  it("100% renda fixa particionada reproduz o cenário de um único investimento", () => {
    const single = computePlan(SCENARIO_DEFAULTS);
    const partitioned = computePlan({
      ...SCENARIO_DEFAULTS,
      allocations: [defaultAllocation("rendafixa", 100)],
    });
    expect(partitioned.K).toBeCloseTo(single.K, 6);
    expect(partitioned.cNeed).toBeCloseTo(single.cNeed, 6);
  });

  it("carteira mista termina zerada e soma as fatias em 100%", () => {
    const allocations = presetAllocations("balanceada", "realista");
    const plan = computePlan({ ...SCENARIO_DEFAULTS, allocations });
    expect(plan.buckets.reduce((sum, bucket) => sum + bucket.weight, 0)).toBeCloseTo(100, 6);
    expect(plan.required.endReal).toBeCloseTo(0, 1);
    expect(plan.buckets.length).toBeGreaterThan(1);
    expect(plan.realAnnual).toBeGreaterThan(0);
  });

  it("rendimento zero ainda exige capital e não desconta IPCA de ETF real", () => {
    const zero = computePlan({
      ...SCENARIO_DEFAULTS,
      allocations: [{ ...defaultAllocation("isento", 100), retPct: 0, retKind: "nominal" }],
    });
    expect(zero.K).toBeGreaterThan(0);

    const voo = computePlan({
      ...SCENARIO_DEFAULTS,
      allocations: [defaultAllocation("etf_voo", 100, "realista")],
    });
    expect(voo.realAnnual).toBeCloseTo(0.109, 8);
    expect(voo.realAnnual).not.toBeCloseTo(0.069, 2);
  });

  it("renda alta dispara IRPFM; LCI nova continua fora da base", () => {
    const high = computePlan({
      ...SCENARIO_DEFAULTS,
      renda: 80_000,
      inss: 0,
      saldo: 20_000_000,
      allocations: [defaultAllocation("acoes", 100)],
    });
    expect(high.irpfmAnnual).toBeGreaterThan(0);

    const lci = computePlan({
      ...SCENARIO_DEFAULTS,
      renda: 80_000,
      inss: 0,
      saldo: 20_000_000,
      allocations: [defaultAllocation("rf5", 100)],
    });
    expect(lci.irpfmAnnual).toBe(0);
  });

  it("cenário pessimista do VOO pede mais capital do que o realista", () => {
    const realista = computePlan({
      ...SCENARIO_DEFAULTS,
      allocations: [defaultAllocation("etf_voo", 100, "realista")],
    });
    const pessimista = computePlan({
      ...SCENARIO_DEFAULTS,
      allocations: [defaultAllocation("etf_voo", 100, "pessimista")],
    });
    expect(pessimista.K).toBeGreaterThan(realista.K);
  });
});

describe("leitura de números", () => {
  it("aceita real, milhar com ponto e vírgula decimal", () => {
    expect(parseNum("0,2")).toBeCloseTo(0.2);
    expect(parseNum("300.000")).toBe(300000);
    expect(parseNum("R$ 8.000")).toBe(8000);
    expect(parseNum("1.100.000,50")).toBeCloseTo(1100000.5);
  });
});
