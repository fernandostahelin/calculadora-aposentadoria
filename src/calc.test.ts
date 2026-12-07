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
      const plan = computePlan({
        ...SCENARIO_DEFAULTS,
        veh: option.value,
        ratePct: DEFAULT_RATE[option.value],
        feePct: DEFAULT_FEE[option.value],
      });
      const last = plan.required.rows[plan.required.rows.length - 1];
      expect(last?.age).toBe(85);
      expect(plan.required.depletionAge).toBeNull();
      expect(plan.required.endReal).toBeGreaterThanOrEqual(0);
      expect(plan.required.endReal).toBeCloseTo(0, 2);
    },
  );
});

describe("leitura de números", () => {
  it("aceita real, milhar com ponto e vírgula decimal", () => {
    expect(parseNum("0,2")).toBeCloseTo(0.2);
    expect(parseNum("300.000")).toBe(300000);
    expect(parseNum("R$ 8.000")).toBe(8000);
    expect(parseNum("1.100.000,50")).toBeCloseTo(1100000.5);
  });
});
