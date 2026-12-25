import { describe, expect, it } from "vitest";
import { FUSO_PADRAO as FUSO } from "../tarefas/datas";
import { confereComRegistro, editada, jaLancado, lerDuracao, minutosPorDia, nomeDoProjeto, parada, validar } from "./regras";
import type { Hora } from "./tipos";

const HOJE = "2026-12-25";
/** Horário de São Paulo. */
const sp = (dia: string, hora: string) => Date.parse(`${dia}T${hora}-03:00`);
const hora = (d: Partial<Hora> = {}): Hora => ({ id: "1", versao: "v1", data: "2026-12-24", projeto: "site", minutos: 60, origem: "manual", ...d });

describe("lançamento manual", () => {
  const entrada = { data: HOJE, projeto: "site", duracao: "1h30" };
  it("lê a duração como se escreve", () => {
    expect(["1h30", "45m", "90m", "2h", "1,5h", " 1H 05 ", "0"].map(lerDuracao)).toEqual([90, 45, 90, 120, 90, 65, 0].map((min) => ({ min })));
    for (const t of ["abc", "1:30", "-10", "99999999999999999999", "99999999999999999999h"]) expect(lerDuracao(t)).toEqual({ erro: "Use 45m, 1h ou 1h30." });
    expect(lerDuracao("  ")).toEqual({ erro: "Diga quanto tempo." });
  });
  it("não adivinha: sem unidade ou com minutos demais, pergunta", () => {
    expect(["2", "24", "90", "1h90", "1h60m"].map(lerDuracao)).toEqual([
      { erro: "Faltou a unidade: 2h ou 2m?" },
      { erro: "Faltou a unidade: 24h ou 24m?" },
      { erro: "Faltou a unidade: 90m?" },
      { erro: "Os minutos vão até 59. Seria 2h30?" },
      { erro: "Os minutos vão até 59. Seria 2h?" },
    ]);
  });
  it("aceita o válido e limpa o texto", () => {
    expect(validar({ ...entrada, projeto: " site\u200b  novo ", nota: "  " }, HOJE)).toEqual({
      ok: true,
      dados: { data: HOJE, projeto: "site novo", minutos: 90, nota: undefined },
    });
  });
  it("recusa dia futuro, projeto vazio, duração fora do dia e nota longa", () => {
    const erros = (e: object) => {
      const v = validar({ ...entrada, ...e }, HOJE);
      return v.ok ? [] : Object.keys(v.erros);
    };
    expect(erros({ data: "2026-12-26" })).toEqual(["data"]);
    expect(erros({ data: "2026-02-30" })).toEqual(["data"]);
    expect(erros({ projeto: " \u200b" })).toEqual(["projeto"]);
    expect(erros({ projeto: "x".repeat(121) })).toEqual(["projeto"]);
    for (const duracao of ["0", "0m", "24h01", "2", "1h90", "x", undefined]) expect(erros({ duracao })).toEqual(["duracao"]);
    expect(erros({ nota: "x".repeat(201) })).toEqual(["nota"]);
    expect(erros({ duracao: "24h" })).toEqual([]);
  });
  it("corta o nome do registro sem partir um emoji", () => {
    expect([...nomeDoProjeto("👾".repeat(130))]).toHaveLength(120);
  });
});

describe("cronômetro", () => {
  const c = { projeto: "site", inicio: new Date(sp("2026-12-24", "23:30:20")).toISOString() };
  it("divide na meia-noite sem perder nem criar minuto", () => {
    expect(minutosPorDia(sp("2026-12-24", "23:30:20"), sp("2026-12-25", "00:20:30"), FUSO)).toEqual([
      { data: "2026-12-24", minutos: 29 },
      { data: "2026-12-25", minutos: 21 },
    ]);
    // 20 s antes e 50 s depois: 1 minuto, que cai no dia em que se completou.
    expect(minutosPorDia(sp("2026-12-24", "23:59:40"), sp("2026-12-25", "00:00:50"), FUSO)).toEqual([{ data: "2026-12-25", minutos: 1 }]);
  });
  it("menos de 1 minuto não grava linha", () => {
    expect(parada(c, Date.parse(c.inicio) + 59_999, FUSO)).toEqual({ tipo: "gravar", linhas: [] });
    expect(parada(c, Date.parse(c.inicio), FUSO)).toEqual({ tipo: "gravar", linhas: [] });
  });
  it("com o relógio antes do começo, não dá por encerrado", () => {
    expect(parada(c, Date.parse(c.inicio) - 1, FUSO)).toEqual({ tipo: "relogio" });
    expect(parada(c, Date.parse(c.inicio) - 3_600_000, FUSO, 20)).toEqual({ tipo: "relogio" });
  });
  it("com mais de 12 h, pede para conferir; o corrigido conta do começo", () => {
    const depois = Date.parse(c.inicio) + 13 * 3_600_000;
    expect(parada(c, Date.parse(c.inicio) + 12 * 3_600_000, FUSO).tipo).toBe("gravar");
    expect(parada(c, depois, FUSO)).toEqual({ tipo: "conferir", minutos: 780 });
    expect(parada(c, depois, FUSO, 20)).toEqual({ tipo: "gravar", linhas: [{ data: "2026-12-24", minutos: 20, projeto: "site" }] });
    expect(parada(c, depois, FUSO, 780)).toMatchObject({ tipo: "gravar", linhas: [{ minutos: 29 }, { minutos: 751 }] });
    for (const fora of [0, 781]) expect(parada(c, depois, FUSO, fora)).toEqual({ tipo: "invalida", minutos: 780 });
  });
  it("esquecido por dias, nenhum dia passa de 24 h", () => {
    const linhas = minutosPorDia(sp("2026-12-20", "10:00:00"), sp("2026-12-23", "10:00:00"), FUSO);
    expect(linhas.map((l) => l.minutos)).toEqual([840, 1440, 1440, 600]);
  });
});

describe("tempo em dobro", () => {
  const agora = sp(HOJE, "10:00:00");
  const alvo = { data: "2026-12-24", projeto: "Site" };
  it("soma cronômetro e manual do mesmo dia e projeto, sem ligar para maiúscula", () => {
    const horas = [hora(), hora({ origem: "timer", minutos: 5 }), hora({ origem: "sugestao", minutos: 500 }), hora({ projeto: "outro" }), hora({ data: HOJE })];
    expect(jaLancado(horas, null, alvo, agora, FUSO)).toBe(65);
  });
  it("conta também o cronômetro que ainda corre desde aquele dia", () => {
    const c = { projeto: "site", inicio: new Date(sp("2026-12-24", "23:00:00")).toISOString() };
    expect(jaLancado([], c, alvo, agora, FUSO)).toBe(60);
    expect(jaLancado([], { ...c, projeto: "outro" }, alvo, agora, FUSO)).toBe(0);
  });
  it("a sugestão decidida não troca de dia nem de projeto", () => {
    const dados = { data: HOJE, projeto: "outro", minutos: 30, nota: "n" };
    expect(editada(hora({ origem: "sugestao" }), dados)).toEqual({ data: "2026-12-24", projeto: "site", minutos: 30, nota: "n" });
    expect(editada(hora(), dados)).toEqual(dados);
  });
});

describe("a sugestão contra o registro", () => {
  const d = { data: "2026-12-24", projeto: "site", minutos: 60, jaLancado: 0, gravar: 45 };
  const tempos = [{ data: "2026-12-24", projeto: "site", minutos: 60 }];
  it("só vale se o registro diz o mesmo e o dia acabou", () => {
    expect(confereComRegistro([d], tempos, HOJE)).toBe(true);
    expect(confereComRegistro([{ ...d, minutos: 59 }], tempos, HOJE)).toBe(false);
    expect(confereComRegistro([d, { ...d, projeto: "inventado" }], tempos, HOJE)).toBe(false);
    expect(confereComRegistro([d], tempos, "2026-12-24")).toBe(false);
  });
});
