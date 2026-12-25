import { describe, expect, it } from "vitest";
import {
  applyBrlInput,
  blurBrl,
  focusBrl,
  formatBrl,
  formatBrlLive,
  parseBrl,
} from "./format.ts";

function typeDigits(start: string, keys: string): { value: string; caret: number } {
  let value = start;
  let caret = start.length;
  for (const key of keys) {
    const next = value.slice(0, caret) + key + value.slice(caret);
    const edited = applyBrlInput(value, next, caret + key.length);
    value = edited.value;
    caret = edited.caret;
  }
  return { value, caret };
}

describe("formatação de reais", () => {
  it("mostra o padrão brasileiro com prefixo, milhar e centavos", () => {
    expect(formatBrl(40000)).toBe("R$ 40.000,00");
    expect(formatBrl(0)).toBe("R$ 0,00");
    expect(formatBrl(40000.5)).toBe("R$ 40.000,50");
    expect(formatBrl(125500.75)).toBe("R$ 125.500,75");
    expect(formatBrl(8000)).toBe("R$ 8.000,00");
  });

  it("normaliza vazio e valores inválidos para zero", () => {
    expect(formatBrl(Number.NaN)).toBe("R$ 0,00");
    expect(blurBrl("")).toBe("R$ 0,00");
    expect(blurBrl("R$ ")).toBe("R$ 0,00");
    expect(blurBrl("abc")).toBe("R$ 0,00");
    expect(parseBrl("")).toBe(0);
    expect(parseBrl("xyz")).toBe(0);
  });
});

describe("leitura de reais", () => {
  it("aceita dígitos crus, ponto decimal e o formato brasileiro", () => {
    expect(parseBrl("40000")).toBe(40000);
    expect(parseBrl("40000.50")).toBeCloseTo(40000.5);
    expect(parseBrl("40.000,50")).toBeCloseTo(40000.5);
    expect(parseBrl("R$ 40.000,00")).toBe(40000);
    expect(parseBrl("R$ 40.000,50")).toBeCloseTo(40000.5);
    expect(parseBrl("R$ 125.500,75")).toBeCloseTo(125500.75);
    expect(parseBrl("0")).toBe(0);
    expect(parseBrl("R$ 0,00")).toBe(0);
  });

  it("trata ponto de milhar sem confundir com decimal", () => {
    expect(parseBrl("40.000")).toBe(40000);
    expect(parseBrl("300.000")).toBe(300000);
    expect(parseBrl("1.100.000,50")).toBeCloseTo(1100000.5);
  });
});

describe("digitação ao vivo", () => {
  it("agrupa milhares enquanto digita 40000, sem máscara de caixa", () => {
    const typed = typeDigits("", "40000");
    expect(typed.value).toBe("R$ 40.000");
    expect(parseBrl(typed.value)).toBe(40000);
    expect(blurBrl(typed.value)).toBe("R$ 40.000,00");
  });

  it("permite vírgula opcional para centavos", () => {
    const typed = typeDigits("", "40000,50");
    expect(typed.value).toBe("R$ 40.000,50");
    expect(parseBrl(typed.value)).toBeCloseTo(40000.5);
    expect(blurBrl(typed.value)).toBe("R$ 40.000,50");
  });

  it("completa ,00 ao sair do campo e na exibição inicial", () => {
    expect(formatBrlLive("8000")).toBe("R$ 8.000");
    expect(blurBrl("R$ 8.000")).toBe("R$ 8.000,00");
    expect(focusBrl("R$ 8.000,00")).toBe("R$ 8.000");
    expect(focusBrl("R$ 8.000,50")).toBe("R$ 8.000,50");
  });

  it("aceita colar valores crus ou já formatados", () => {
    expect(applyBrlInput("", "40000", 5).value).toBe("R$ 40.000");
    expect(applyBrlInput("", "40000.50", 8).value).toBe("R$ 40.000,50");
    expect(applyBrlInput("", "40.000,50", 9).value).toBe("R$ 40.000,50");
    expect(applyBrlInput("", "R$ 125.500,75", 14).value).toBe("R$ 125.500,75");
    expect(applyBrlInput("R$ 8.000,00", "40000", 5).value).toBe("R$ 40.000");
  });

  it("limpa o campo para vazio e volta a R$ 0,00 no blur", () => {
    const cleared = applyBrlInput("R$ 8.000", "", 0);
    expect(cleared.value).toBe("");
    expect(cleared.amount).toBe(0);
    expect(blurBrl(cleared.value)).toBe("R$ 0,00");
  });

  it("mantém o cursor depois do dígito quando o milhar aparece", () => {
    const afterThree = typeDigits("", "400");
    expect(afterThree.value).toBe("R$ 400");
    const afterFour = applyBrlInput(
      afterThree.value,
      `${afterThree.value}0`,
      afterThree.value.length + 1,
    );
    expect(afterFour.value).toBe("R$ 4.000");
    expect(afterFour.caret).toBe(afterFour.value.length);
  });

  it("edita no meio do valor sem pular o cursor para o fim", () => {
    const start = "R$ 40.000";
    const caretAfterFirstDigit = start.indexOf("4") + 1;
    const next = `${start.slice(0, caretAfterFirstDigit)}5${start.slice(caretAfterFirstDigit)}`;
    const edited = applyBrlInput(start, next, caretAfterFirstDigit + 1);
    expect(edited.value).toBe("R$ 450.000");
    expect(edited.caret).toBe(edited.value.indexOf("5") + 1);
    expect(parseBrl(edited.value)).toBe(450000);
  });

  it("apagar o ponto de milhar remove o dígito anterior", () => {
    const start = "R$ 40.000";
    const dot = start.indexOf(".");
    const next = start.slice(0, dot) + start.slice(dot + 1);
    const edited = applyBrlInput(start, next, dot);
    expect(edited.value).toBe("R$ 4.000");
    expect(parseBrl(edited.value)).toBe(4000);
  });

  it("ignora letras e limita os centavos a duas casas", () => {
    expect(formatBrlLive("R$ 12a3")).toBe("R$ 123");
    expect(formatBrlLive("10,999")).toBe("R$ 10,99");
    expect(parseBrl("10,999")).toBeCloseTo(10.99);
  });
});
