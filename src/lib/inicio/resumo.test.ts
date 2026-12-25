import { describe, expect, it } from "vitest";
import type { Evento, RespostaAgenda } from "../agenda/tipos";
import { paraTarefa } from "../tarefas/regras";
import type { Tarefa } from "../tarefas/tipos";
import { proximosDias, proximosEventos, repartirLinhas, resumirDia } from "./resumo";

const HOJE = "2026-12-24";
let n = 0;
function tarefa(d: Partial<Tarefa> = {}): Tarefa {
  return { ...paraTarefa(`t${++n}`, n, { texto: `tarefa ${n}`, prio: "media", status: "a_fazer", adiada: 0, prazo: HOJE }), ...d };
}
function evento(d: Partial<Evento> = {}): Evento {
  return { id: `e${++n}`, titulo: "Reunião", diaInteiro: false, livre: false, inicio: HOJE, fim: HOJE, horaInicio: "10:00", horaFim: "11:00", ...d };
}
const agenda = (d: Partial<RespostaAgenda> = {}): RespostaAgenda => ({
  estado: "conectada", eventos: [], feriados: [], desatualizada: false, incompleta: false, ...d,
});

describe("resumo do dia", () => {
  it("não soma as atrasadas na carga de hoje e conta as sem estimativa", () => {
    const r = resumirDia([tarefa({ estMin: 60 }), tarefa(), tarefa({ prazo: "2026-12-20", estMin: 90 })], null, HOJE);
    expect([r.hoje.length, r.estHojeMin, r.hojeSemEstimativa]).toEqual([2, 60, 1]);
    expect([r.atrasadas.length, r.estAtrasadasMin, r.atrasadasSemEstimativa]).toEqual([1, 90, 0]);
  });
  it("separa as concluídas hoje", () => {
    const feita = tarefa({ feita: true, status: "feita", feito: HOJE, estMin: 30 });
    const r = resumirDia([feita, tarefa({ feita: true, status: "feita", feito: "2026-12-23" })], null, HOJE);
    expect(r.feitasHoje).toEqual([feita]);
    expect(r.estHojeMin).toBe(0);
  });
  it("só diz o tempo de agenda quando ela respondeu", () => {
    const eventos = [evento()];
    expect(resumirDia([], agenda({ eventos }), HOJE).agendaMin).toBe(60);
    expect(resumirDia([], agenda(), HOJE).agendaMin).toBe(0);
    for (const estado of ["expirada", "indisponivel", "desconectada", "nao-configurada"] as const) {
      expect(resumirDia([], agenda({ estado, eventos }), HOJE).agendaMin).toBeNull();
    }
    expect(resumirDia([], null, HOJE).agendaMin).toBeNull();
  });
});

describe("próximos eventos", () => {
  const agora = { dia: HOJE, min: 10 * 60 + 30 };
  it("mantém o que está em andamento e tira o que acabou", () => {
    const andamento = evento();
    const acabou = evento({ horaInicio: "09:00", horaFim: "10:30" });
    const amanha = evento({ inicio: "2026-12-25", fim: "2026-12-25", horaInicio: "08:00" });
    expect(proximosEventos([amanha, acabou, andamento], agora)).toEqual([andamento, amanha]);
  });
  it("mostra o dia inteiro de hoje e respeita o limite", () => {
    const inteiro = evento({ diaInteiro: true, horaInicio: undefined, horaFim: undefined });
    expect(proximosEventos([evento(), evento(), inteiro], agora, 2)[0]).toBe(inteiro);
    expect(proximosEventos([evento(), evento(), inteiro], agora, 2)).toHaveLength(2);
  });
});

describe("próximos dias", () => {
  it("começa amanhã e traz tarefas, eventos e feriado", () => {
    const amanha = "2026-12-25";
    const dias = proximosDias(
      [tarefa(), tarefa({ prazo: amanha, estMin: 45 })],
      agenda({ eventos: [evento({ inicio: HOJE, fim: amanha, horaInicio: "22:00", horaFim: "00:00" }), evento({ inicio: amanha, fim: amanha })], feriados: [{ data: amanha, nome: "Natal" }] }),
      HOJE,
    );
    expect(dias).toHaveLength(7);
    expect(dias[0]).toEqual({ data: amanha, tarefas: 1, estMin: 45, eventos: 1, feriado: "Natal" });
  });
  it("ignora dados de uma agenda que não respondeu", () => {
    expect(proximosDias([], agenda({ estado: "expirada", feriados: [{ data: "2026-12-25", nome: "Natal" }] }), HOJE)[0].feriado).toBeUndefined();
  });
});

describe("linhas que cabem", () => {
  it("divide o espaço e passa adiante o que sobra", () => {
    expect(repartirLinhas(5, 2, 3)).toEqual({ atrasadas: 2, hoje: 3 });
    expect(repartirLinhas(6, 9, 9)).toEqual({ atrasadas: 3, hoje: 3 });
    expect(repartirLinhas(6, 9, 1)).toEqual({ atrasadas: 5, hoje: 1 });
    expect(repartirLinhas(6, 0, 9)).toEqual({ atrasadas: 0, hoje: 6 });
  });
  it("sem limite de tela, vai até 5 e 8", () => {
    expect(repartirLinhas(null, 20, 20)).toEqual({ atrasadas: 5, hoje: 8 });
  });
});
