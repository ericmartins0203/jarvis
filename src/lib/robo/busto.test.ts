import { describe, expect, it } from "vitest";
import { bustoProcedural } from "./busto";
import type { Figura } from "./tipos";

describe.each([
  { detalhe: 1, teto: 60_000 },
  { detalhe: 0.36, teto: 15_000 },
])("busto com detalhe $detalhe", ({ detalhe, teto }) => {
  const f = bustoProcedural(detalhe) as Figura;
  const n = f.posicoes.length / 3;

  it("cabe no orçamento de triângulos", () => {
    expect(f.indices.length / 3).toBeLessThan(teto);
    expect(f.indices.length / 3).toBeGreaterThan(teto / 3);
  });
  it("traz todos os dados de cada vértice, sem NaN, e os índices existem", () => {
    expect([f.normais.length, f.giro.length, f.acabamento.length, f.visor.length]).toEqual([n * 3, n, n * 4, n * 3]);
    for (const lista of [f.posicoes, f.normais, f.giro, f.acabamento, f.visor]) expect(lista.every(Number.isFinite)).toBe(true);
    expect(f.indices.reduce((a, b) => Math.max(a, b))).toBeLessThan(n);
  });
  it("tem a cabeça solta, os ombros parados e o pescoço no meio", () => {
    expect(f.giro.every((g) => g >= 0 && g <= 1)).toBe(true);
    let torcendo = 0;
    f.giro.forEach((g, v) => {
      const y = f.posicoes[v * 3 + 1];
      if (y > 0.1) expect(g).toBe(1);
      if (y < -0.6) expect(g).toBe(0);
      if (g > 0 && g < 1) torcendo++;
    });
    expect(torcendo).toBeGreaterThan(50);
  });
  it("é simétrico e tem visor", () => {
    let esquerda = 0;
    let direita = 0;
    for (let v = 0; v < n; v++) {
      esquerda = Math.min(esquerda, f.posicoes[v * 3]);
      direita = Math.max(direita, f.posicoes[v * 3]);
    }
    expect(direita).toBeCloseTo(-esquerda, 2);
    expect(f.visor.some((x, i) => i % 3 === 2 && x === 1)).toBe(true);
  });
  it("tem as faces viradas para o mesmo lado das normais", () => {
    let erradas = 0;
    const p = (i: number) => [f.posicoes[i * 3], f.posicoes[i * 3 + 1], f.posicoes[i * 3 + 2]];
    for (let t = 0; t < f.indices.length; t += 3) {
      const [a, b, c] = [f.indices[t], f.indices[t + 1], f.indices[t + 2]];
      const [A, B, C] = [p(a), p(b), p(c)];
      const u = B.map((v, k) => v - A[k]);
      const w = C.map((v, k) => v - A[k]);
      const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      let lado = 0;
      for (const i of [a, b, c]) for (let k = 0; k < 3; k++) lado += face[k] * f.normais[i * 3 + k];
      if (lado < 0) erradas++;
    }
    expect(erradas / (f.indices.length / 3)).toBeLessThan(0.005);
  });
});

it("sai igual toda vez", () => {
  expect(bustoProcedural(0.36)).toEqual(bustoProcedural(0.36));
});
