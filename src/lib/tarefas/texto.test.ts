import { describe, expect, it } from "vitest";
import { validar } from "./regras";
import { limparTexto } from "./texto";

describe("limparTexto", () => {
  it("tira controle, bidi, largura zero e tags invisíveis", () => {
    expect(limparTexto("a\u0000b\u202Ec\u2066d\u200Be\u00ADf\u200Dg\u{E0041}h\uFE0Fi\u3164j")).toBe("abcdefghij");
  });

  it("junta espaços e quebras de linha", () => {
    expect(limparTexto("  um\n\tdois \u200b três ")).toBe("um dois três");
  });

  it("não mexe nos emojis nem nos acentos", () => {
    for (const t of ["👩‍💻 código", "👨‍👩‍👧‍👦", "👩🏽‍🚀", "❤️‍🔥", "🏳️‍🌈", "1️⃣ ação"]) expect(limparTexto(t)).toBe(t);
  });

  it("vale no texto e no projeto; só invisíveis é vazio", () => {
    expect(validar({ texto: "Li\u202Egar", projeto: "de\u200Bmo" })).toMatchObject({ ok: true, dados: { texto: "Ligar", projeto: "demo" } });
    expect(validar({ texto: "\u200B\u202E" })).toMatchObject({ ok: false });
  });
});
