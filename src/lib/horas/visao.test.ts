import { describe, expect, it } from "vitest";
import { FUSO_PADRAO as FUSO } from "../tarefas/datas";
import { DemoDeHoras } from "./demo";
import type { Hora } from "./tipos";
import { manterNoLugar, montarSemana, resumirHoras, semanasAcompanhadas, semanasEsperando, type Situacao } from "./visao";

const HOJE = "2026-12-25"; // sexta
const agora = Date.parse(`${HOJE}T12:00:00-03:00`);
const hora = (d: Partial<Hora> = {}): Hora => ({ id: "1", versao: "v1", data: "2026-12-22", projeto: "site", minutos: 60, origem: "sugestao", ...d });
const situacao = (d: Partial<Situacao> = {}): Situacao => ({ horas: [], tempos: [], cronometro: null, hoje: HOJE, agora, fuso: FUSO, ...d });
const tempo = (data: string, projeto = "site", minutos = 30) => ({ data, projeto, minutos });

describe("a semana", () => {
  it("separa o que conta, o que espera, o de hoje e o descartado", () => {
    const s = montarSemana("2026-12-21", situacao({
      horas: [hora(), hora({ projeto: "app", minutos: 0 }), hora({ projeto: "Site", origem: "manual", minutos: 15 })],
      tempos: [tempo("2026-12-22"), tempo("2026-12-22", "app"), tempo("2026-12-23"), tempo(HOJE, "app", 10), tempo("2026-12-18")],
    }));
    expect(s.total).toBe(75);
    expect(s.totalPorDia).toEqual([0, 75, 0, 0, 0, 0, 0]);
    // "Site" e "site" ficam na mesma linha; o decidido não volta como sugestão.
    expect(s.linhas.map((l) => [l.projeto, l.total])).toEqual([["site", 75], ["app", 0]]);
    expect(s.linhas[0].dias[2]).toEqual({ confirmado: 0, esperando: 30, parcial: 0 });
    expect(s.linhas[1].dias[4]).toEqual({ confirmado: 0, esperando: 0, parcial: 10 });
    expect(s.sugestoes).toEqual([{ ...tempo("2026-12-23"), jaLancado: 0 }]);
    expect(s.hojeAteAgora).toEqual([tempo(HOJE, "app", 10)]);
    expect(s.descartadas.map((h) => h.projeto)).toEqual(["app"]);
  });

  it("a decisão vale para o projeto escrito de outro jeito", () => {
    const s = montarSemana("2026-12-21", situacao({ horas: [hora({ projeto: "Site" })], tempos: [tempo("2026-12-22")] }));
    expect(s.sugestoes).toEqual([]);
    expect(s.decididas.map((h) => h.projeto)).toEqual(["Site"]);
  });

  it("a sugestão avisa do que já foi lançado", () => {
    const s = montarSemana("2026-12-21", situacao({ horas: [hora({ data: "2026-12-23", origem: "timer", minutos: 20 })], tempos: [tempo("2026-12-23")] }));
    expect(s.sugestoes[0].jaLancado).toBe(20);
    expect(s.total).toBe(20);
  });
});

describe("a lista na tela", () => {
  const s = (data: string, projeto: string, minutos = 30) => ({ data, projeto, minutos, jaLancado: 0 });
  it("quem já apareceu não sai nem muda de lugar; o número acompanha e o novo entra no fim", () => {
    const naTela = [s("2026-12-21", "b"), s("2026-12-21", "a"), s("2026-12-22", "a")];
    const depois = manterNoLugar(naTela, [s("2026-12-21", "c"), s("2026-12-21", "A", 90), s("2026-12-22", "a")]);
    expect(depois.map((x) => [x.data.slice(8), x.projeto, x.minutos])).toEqual([["21", "b", 30], ["21", "A", 90], ["22", "a", 30], ["21", "c", 30]]);
    expect(manterNoLugar(depois, [])).toEqual(depois);
  });
});

describe("o resumo da home", () => {
  it("soma só o confirmado e lembra das semanas anteriores", () => {
    const s = situacao({
      horas: [hora(), hora({ projeto: "app", minutos: 90, origem: "timer" }), hora({ data: "2026-12-18", minutos: 999 })],
      tempos: [tempo("2026-12-22"), tempo("2026-12-23"), tempo("2026-12-17"), tempo(HOJE)],
    });
    expect(resumirHoras(s)).toMatchObject({
      total: 150,
      projetos: [{ projeto: "app", minutos: 90 }, { projeto: "site", minutos: 60 }],
      esperando: 2,
      semanaEsperando: "2026-12-14",
    });
    expect(semanasEsperando(s)).toEqual([{ semana: "2026-12-14", sugestoes: 1 }, { semana: "2026-12-21", sugestoes: 1 }]);
  });
  it("acompanha a semana atual e as quatro anteriores", () => {
    expect(semanasAcompanhadas(HOJE)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"]);
  });
});

describe("a demo", () => {
  it.each(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-25", "2026-12-27"])("em %s, tem horas, sugestões e uma que somaria em dobro", async (hoje) => {
    const ms = Date.parse(`${hoje}T12:00:00-03:00`);
    const demo = new DemoDeHoras(hoje, ms, FUSO);
    const semanas = semanasAcompanhadas(hoje);
    const s = situacao({ hoje, agora: ms, horas: await demo.repositorio.listar(semanas[0], hoje), tempos: demo.registro(semanas, ms).tempos });
    const esperando = semanas.flatMap((x) => montarSemana(x, s).sugestoes);
    expect(esperando.length).toBeGreaterThanOrEqual(4);
    expect(esperando.filter((x) => x.jaLancado > 0)).toHaveLength(1);
    expect(semanas.reduce((t, x) => t + montarSemana(x, s).total, 0)).toBeGreaterThan(600);
    // Virou o dia com o servidor no ar: o passado continua igual.
    expect(demo.registro(semanas, ms + 86_400_000).tempos.filter((t) => t.data < hoje)).toEqual(s.tempos.filter((t) => t.data < hoje));
  });
});
