import { describe, expect, it } from "vitest";
import type { Evento, RespostaAgenda } from "../agenda/tipos";
import { paraTarefa } from "../tarefas/regras";
import type { Tarefa } from "../tarefas/tipos";
import { ABERTURA, angulo, marcasDoDia } from "./anel";

const HOJE = "2026-12-24";
let n = 0;
const tarefa = (d: Partial<Tarefa> = {}): Tarefa => ({
  ...paraTarefa(`t${++n}`, n, { texto: `tarefa ${n}`, prio: "media", status: "a_fazer", adiada: 0, prazo: HOJE, hora: "10:00" }),
  ...d,
});
const evento = (d: Partial<Evento> = {}): Evento => ({
  id: `e${++n}`, titulo: "Reunião", diaInteiro: false, livre: false, inicio: HOJE, fim: HOJE, horaInicio: "10:00", horaFim: "11:00", ...d,
});
const agenda = (eventos: Evento[], d: Partial<RespostaAgenda> = {}): RespostaAgenda => ({
  estado: "conectada", eventos, feriados: [], desatualizada: false, incompleta: false, ...d,
});

describe("ângulo no mostrador", () => {
  it("vai de uma ponta à outra, com o meio-dia no topo", () => {
    expect([angulo(0), angulo(720), angulo(1440)]).toEqual([-ABERTURA, 0, ABERTURA]);
    expect(angulo(9999)).toBe(ABERTURA);
  });
});

describe("marcas do dia", () => {
  it("só traz o que é de hoje e tem hora", () => {
    const m = marcasDoDia(
      [tarefa(), tarefa({ hora: undefined }), tarefa({ prazo: "2026-12-23" })],
      agenda([evento(), evento({ diaInteiro: true, horaInicio: undefined, horaFim: undefined }), evento({ inicio: "2026-12-25", fim: "2026-12-25" })]),
      HOJE,
      0,
    );
    expect(m.map((x) => x.tipo)).toEqual(["evento", "tarefa"]);
  });
  it("não mostra evento de agenda que não respondeu", () => {
    expect(marcasDoDia([], agenda([evento()], { estado: "indisponivel" }), HOJE, 0)).toEqual([]);
    expect(marcasDoDia([], null, HOJE, 0)).toEqual([]);
  });
  it("a tarefa aberta passa do horário só depois da estimativa; a feita, nunca", () => {
    const estados = (agora: number | null) =>
      marcasDoDia([tarefa({ estMin: 60 }), tarefa(), tarefa({ feita: true, status: "feita", feito: HOJE })], null, HOJE, agora).map((m) => m.estado).sort();
    expect(estados(null)).toEqual(["feita", "vem", "vem"]);
    expect(estados(10 * 60 + 30)).toEqual(["agora", "feita", "passou"]);
    expect(estados(11 * 60)).toEqual(["feita", "passou", "passou"]);
  });
  it("separa em faixas o que se sobrepõe", () => {
    const m = marcasDoDia([tarefa(), tarefa(), tarefa({ hora: "15:00" })], agenda([evento(), evento({ horaInicio: "10:30", horaFim: "12:00" }), evento({ horaInicio: "11:00" , horaFim: "12:00" })]), HOJE, 0);
    expect(m.filter((x) => x.tipo === "evento").map((x) => x.faixa)).toEqual([0, 1, 0]);
    expect(m.filter((x) => x.tipo === "tarefa").map((x) => x.faixa)).toEqual([0, 1, 0]);
  });
  it("corta na meia-noite o que atravessa o dia e diz de onde vem", () => {
    const [antes, depois] = marcasDoDia([], agenda([
      evento({ inicio: "2026-12-23", horaInicio: "22:00", horaFim: "01:00" }),
      evento({ fim: "2026-12-25", horaInicio: "23:00", horaFim: "02:00" }),
    ]), HOJE, 0);
    expect([antes.inicio, antes.fim, antes.horario]).toEqual([0, 60, "desde ontem a 01:00"]);
    expect([depois.inicio, depois.fim, depois.horario]).toEqual([1380, 1440, "23:00 a amanhã"]);
  });
});
