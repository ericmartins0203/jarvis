import { describe, expect, it } from "vitest";
import { bustoProcedural } from "./busto";
import { GRUPO, type NuvemDePontos } from "./tipos";

describe.each([2000, 9000])("busto com %i pontos", (n) => {
  const nuvem = bustoProcedural(n) as NuvemDePontos;
  it("tem a quantidade exata", () => {
    expect(nuvem.posicoes).toHaveLength(n * 3);
    expect(nuvem.normais).toHaveLength(n * 3);
    expect(nuvem.grupos).toHaveLength(n);
  });
  it("não tem NaN e cabe na caixa", () => {
    expect(nuvem.posicoes.every((v) => Number.isFinite(v) && Math.abs(v) < 1.15)).toBe(true);
    expect(nuvem.normais!.every(Number.isFinite)).toBe(true);
  });
  it("tem todas as partes", () => {
    expect(new Set(nuvem.grupos)).toEqual(new Set(Object.values(GRUPO)));
  });
});

it("sai igual toda vez", () => {
  expect(bustoProcedural(2000)).toEqual(bustoProcedural(2000));
});
