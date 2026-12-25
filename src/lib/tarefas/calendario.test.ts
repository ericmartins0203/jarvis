import { describe, expect, it } from "vitest";
import { horaEncaixada, mesDeslocado, montarDia, semanasAte, semanasDoMes, tarefasDoDia } from "./calendario";
import { paraTarefa } from "./regras";
import type { Tarefa } from "./tipos";

const DIA = "2026-12-24";
let n = 0;
function tarefa(d: Partial<Tarefa> = {}): Tarefa {
  const base = paraTarefa(`t${++n}`, n, { texto: `tarefa ${n}`, prio: "media", status: "a_fazer", adiada: 0, prazo: DIA });
  return { ...base, ...d };
}

describe("grade do mês", () => {
  it("cobre o mês com semanas de segunda a domingo", () => {
    const dez = semanasDoMes(DIA);
    expect(dez).toHaveLength(5);
    expect(dez[0][0]).toBe("2026-11-30");
    expect(dez[4][6]).toBe("2027-01-03");
  });
  it("funciona no mês que cabe em 4 semanas e no que ocupa 6", () => {
    expect(semanasDoMes("2027-02-10")).toHaveLength(4);
    expect(semanasDoMes("2026-08-01")).toHaveLength(6);
  });
  it("desloca o mês sem pular os curtos e virando o ano", () => {
    expect(mesDeslocado("2027-01-31", 1)).toBe("2027-02-01");
    expect(mesDeslocado("2027-01-31", -1)).toBe("2026-12-01");
  });
  it("conta as semanas até um dia", () => {
    expect(semanasAte(DIA, "2026-12-27")).toBe(0);
    expect(semanasAte(DIA, "2026-12-28")).toBe(1);
    expect(semanasAte(DIA, "2026-12-01")).toBe(-3);
  });
});

describe("o dia na semana", () => {
  it("põe com horário primeiro, em ordem, e a feita no dia em que foi feita", () => {
    const tarde = tarefa({ hora: "15:00" });
    const cedo = tarefa({ hora: "09:00" });
    const solta = tarefa();
    const feita = tarefa({ prazo: "2026-12-20", feita: true, status: "feita", feito: DIA });
    expect(tarefasDoDia([feita, solta, tarde, cedo], DIA)).toEqual([cedo, tarde, solta, feita]);
  });
  it("divide a largura só entre quem se sobrepõe", () => {
    const a = tarefa({ hora: "09:00", estMin: 120 });
    const b = tarefa({ hora: "10:00", estMin: 60 });
    const c = tarefa({ hora: "11:00", estMin: 30 });
    const { blocos } = montarDia([a, b, c], DIA);
    expect(blocos.map((x) => [x.coluna, x.colunas])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });
  it("usa 30 min sem estimativa e não passa da meia-noite", () => {
    const { blocos } = montarDia([tarefa({ hora: "08:00" }), tarefa({ hora: "23:30", estMin: 180 })], DIA);
    expect(blocos.map((x) => [x.inicio, x.fim])).toEqual([[480, 510], [1410, 1440]]);
  });
  it("compromisso da agenda e tarefa no mesmo horário dividem a largura", () => {
    const evento = { id: "e", titulo: "Reunião", diaInteiro: false, livre: false, inicio: DIA, fim: DIA };
    const parte = { evento, inicio: 555, fim: 600, continuaAntes: false, continuaDepois: false };
    const { blocos, compromissos } = montarDia([tarefa({ hora: "09:00", estMin: 60 })], DIA, [parte]);
    expect([blocos[0].coluna, blocos[0].colunas]).toEqual([0, 2]);
    expect([compromissos[0].coluna, compromissos[0].colunas]).toEqual([1, 2]);
  });
  it("feita em outro dia não ocupa horário", () => {
    const feita = tarefa({ prazo: "2026-12-20", hora: "09:00", feita: true, status: "feita", feito: DIA });
    const { blocos, semHora } = montarDia([feita], DIA);
    expect(blocos).toEqual([]);
    expect(semHora).toEqual([feita]);
  });
});

it("encaixa o horário em 15 min, dentro do dia", () => {
  expect(horaEncaixada(547)).toBe("09:00");
  expect(horaEncaixada(554)).toBe("09:15");
  expect(horaEncaixada(554, "baixo")).toBe("09:00");
  expect(horaEncaixada(-20)).toBe("00:00");
  expect(horaEncaixada(1500)).toBe("23:45");
});
