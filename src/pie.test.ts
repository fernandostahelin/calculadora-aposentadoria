import { describe, expect, it } from "vitest";
import {
  activeSlices,
  donutSlicePath,
  dragBoundary,
  pointerPercent,
  redistributePair,
  snapToIntegers,
} from "./pie.ts";

describe("geometria da pizza", () => {
  it("lê 0% no topo e 25% à direita", () => {
    expect(pointerPercent(0, 0, 0, -10)).toBeCloseTo(0, 6);
    expect(pointerPercent(0, 0, 10, 0)).toBeCloseTo(25, 6);
    expect(pointerPercent(0, 0, 0, 10)).toBeCloseTo(50, 6);
    expect(pointerPercent(0, 0, -10, 0)).toBeCloseTo(75, 6);
  });

  it("monta fatias ativas que fecham 100% e ignora peso zero", () => {
    const slices = activeSlices([
      { id: "a", weight: 60 },
      { id: "b", weight: 0 },
      { id: "c", weight: 40 },
    ]);
    expect(slices.map((slice) => slice.id)).toEqual(["a", "c"]);
    expect(slices[0]?.end).toBeCloseTo(60, 6);
    expect(slices[1]?.end).toBeCloseTo(100, 6);
  });

  it("gera um anel fechado para uma fatia de 100% e um caminho vazio para 0%", () => {
    expect(donutSlicePath(100, 100, 40, 80, 0, 100)).toContain("A 80 80");
    expect(donutSlicePath(100, 100, 40, 80, 10, 10)).toBe("");
  });
});

describe("arraste da borda", () => {
  it("redistribui só o par vizinho, em inteiros, e mantém a soma", () => {
    expect(redistributePair(60, 30, 44.4)).toEqual({ left: 44, right: 46 });
    const next = dragBoundary([60, 30, 10], 0, 45);
    expect(next).toEqual([45, 45, 10]);
    expect(next.reduce((sum, value) => sum + value, 0)).toBe(100);
  });

  it("deixa a fatia chegar a 0% sem estourar o par", () => {
    expect(dragBoundary([20, 15, 65], 0, 0)).toEqual([0, 35, 65]);
    expect(dragBoundary([20, 15, 65], 0, 40)).toEqual([35, 0, 65]);
  });

  it("arrasta a fronteira que fecha o círculo, entre a última e a primeira fatia", () => {
    const next = dragBoundary([50, 30, 20], 2, 10);
    expect(next[2] + next[0]).toBe(70);
    expect(next[1]).toBe(30);
    expect(next.reduce((sum, value) => sum + value, 0)).toBe(100);
  });

  it("arredonda pesos para inteiros que somam 100", () => {
    expect(snapToIntegers([1, 1, 1]).reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(snapToIntegers([60, 30, 10])).toEqual([60, 30, 10]);
  });
});
