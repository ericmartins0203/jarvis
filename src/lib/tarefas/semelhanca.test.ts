import { describe, expect, it } from "vitest";
import { parecidos } from "./semelhanca";

describe("parecidos", () => {
  it("ignora acento, maiúscula e pontuação", () => {
    expect(parecidos("Revisão do orçamento!", "revisao do ORCAMENTO")).toBe(true);
  });

  it("vale a partir de 60% das palavras em comum", () => {
    expect(parecidos("um dois três quatro", "um dois três cinco")).toBe(true); // 3 de 5
    expect(parecidos("um dois três", "um dois quatro")).toBe(false); // 2 de 4
  });

  it("só símbolos: compara como está", () => {
    expect(parecidos("🎉", "🎉")).toBe(true);
    expect(parecidos("🎉", "🚀")).toBe(false);
  });
});
