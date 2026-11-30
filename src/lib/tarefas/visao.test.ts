import { describe, expect, it } from "vitest";
import {
  dataCurta,
  dataPorExtenso,
  diasEntre,
  hojeNoFuso,
  inicioDaSemana,
  prazoRelativo,
  somarDias,
} from "./datas";
import { lerLinha, type Tarefa } from "./parser";
import {
  agruparPorPrazo,
  agruparPorProjeto,
  concluidasRecentes,
  faixaDoTempo,
  filtrar,
  grupoDe,
  ordenar,
  resumir,
  semana,
} from "./visao";

const HOJE = "2026-11-30"; // segunda

let n = 0;
function t(linha: string, feita = false): Tarefa {
  return lerLinha(linha, ++n, feita);
}

const TAREFAS = [
  t("Atrasada antiga [prazo:: 2026-11-27] [projeto:: a] [est:: 1h]"),
  t("Atrasada [prazo:: 2026-11-29] [prio:: alta] [projeto:: b]"),
  t("Hoje baixa [prazo:: 2026-11-30] [prio:: baixa] [projeto:: a] [est:: 30m]"),
  t("Hoje alta [prazo:: 2026-11-30] [prio:: alta] [est:: 2h]"),
  t("Amanhã [prazo:: 2026-12-01] [projeto:: a]"),
  t("Em 7 dias [prazo:: 2026-12-07] [projeto:: c] [est:: 1h]"),
  t("Em 8 dias [prazo:: 2026-12-08] [projeto:: c]"),
  t("Sem prazo [projeto:: c]"),
  t("Feita ontem [projeto:: a] [feito:: 2026-11-29]", true),
  t("Feita há 40 dias [projeto:: a] [feito:: 2026-10-21]", true),
];

describe("datas", () => {
  it("descobre hoje no fuso de São Paulo, não no UTC", () => {
    // 01/12 às 01:30 UTC ainda é 30/11 em São Paulo.
    expect(hojeNoFuso("America/Sao_Paulo", new Date("2026-12-01T01:30:00Z"))).toBe("2026-11-30");
  });

  it("faz contas de dias atravessando mês e ano", () => {
    expect(somarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(diasEntre("2026-11-30", "2026-12-07")).toBe(7);
  });

  it("começa a semana na segunda", () => {
    expect(inicioDaSemana("2026-11-30")).toBe("2026-11-30");
    expect(inicioDaSemana("2026-12-06")).toBe("2026-11-30"); // domingo
    expect(inicioDaSemana("2026-12-03")).toBe("2026-11-30");
  });

  it("escreve as datas em português", () => {
    expect(dataCurta("2026-12-04")).toBe("sex 04/12");
    expect(dataPorExtenso(HOJE)).toBe("segunda, 30 de novembro");
    expect(prazoRelativo("2026-11-27", HOJE)).toBe("há 3 dias");
    expect(prazoRelativo("2026-11-29", HOJE)).toBe("ontem");
    expect(prazoRelativo("2026-12-01", HOJE)).toBe("amanhã");
    expect(prazoRelativo("2026-12-04", HOJE)).toBe("sex 04/12");
  });
});

describe("visão das tarefas", () => {
  it("ordena como a skill: prazo, depois prioridade, sem prazo no fim", () => {
    const textos = ordenar(TAREFAS.filter((x) => !x.feita)).map((x) => x.texto);
    expect(textos.slice(2, 4)).toEqual(["Hoje alta", "Hoje baixa"]);
    expect(textos.at(-1)).toBe("Sem prazo");
  });

  it("separa em grupos por prazo", () => {
    expect(grupoDe(TAREFAS[6], HOJE)).toBe("depois");
    expect(grupoDe(TAREFAS[5], HOJE)).toBe("proximos");
    const grupos = agruparPorPrazo(TAREFAS, HOJE);
    expect(grupos.map((g) => [g.id, g.itens.length])).toEqual([
      ["atrasadas", 2],
      ["hoje", 2],
      ["amanha", 1],
      ["proximos", 1],
      ["depois", 1],
      ["sem-prazo", 1],
    ]);
    expect(grupos[1].estMin).toBe(150);
  });

  it("resume a semana", () => {
    expect(resumir(TAREFAS, HOJE)).toEqual({
      abertas: 8,
      atrasadas: 2,
      hoje: 2,
      semana: 6,
      estSemanaMin: 270,
      semEstimativaNaSemana: 2,
      feitasEm7Dias: 1,
    });
  });

  it("mostra só as concluídas dos últimos 30 dias", () => {
    expect(concluidasRecentes(TAREFAS, HOJE).map((x) => x.texto)).toEqual(["Feita ontem"]);
  });

  it("monta a faixa com as atrasadas à parte e 14 dias a partir de hoje", () => {
    const faixa = faixaDoTempo(TAREFAS, HOJE);
    expect(faixa.atrasadas.abertas).toHaveLength(2);
    expect(faixa.dias).toHaveLength(14);
    expect(faixa.dias[0]).toMatchObject({ data: HOJE, estMin: 150 });
    expect(faixa.dias[7].abertas[0].texto).toBe("Em 7 dias");
  });

  it("monta a semana de segunda a domingo, com as feitas no dia em que foram feitas", () => {
    const dias = semana(TAREFAS, "2026-11-27");
    expect(dias[0].data).toBe("2026-11-23");
    expect(dias[4].abertas[0].texto).toBe("Atrasada antiga");
    expect(dias[6].feitas[0].texto).toBe("Feita ontem");
  });

  it("agrupa por projeto, com atraso primeiro", () => {
    const projetos = agruparPorProjeto(TAREFAS, HOJE);
    expect(projetos.map((p) => p.nome)).toEqual(["a", "b", "sem projeto", "c"]);
    expect(projetos[0]).toMatchObject({ atrasadas: 1, estMin: 90, proximoPrazo: "2026-11-27", feitasEm30Dias: 1 });
  });

  it("filtra por projeto, prioridade, dia e busca sem acento", () => {
    expect(filtrar(TAREFAS, { projeto: "c" })).toHaveLength(3);
    expect(filtrar(TAREFAS, { prio: "alta" })).toHaveLength(2);
    expect(filtrar(TAREFAS, { dia: HOJE })).toHaveLength(2);
    expect(filtrar(TAREFAS, { busca: "amanha" })[0].texto).toBe("Amanhã");
    expect(filtrar(TAREFAS, { projeto: "sem projeto" }).map((x) => x.texto)).toEqual(["Hoje alta"]);
  });
});
