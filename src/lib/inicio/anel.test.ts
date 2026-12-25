import { describe, expect, it } from "vitest";
import type { Evento, RespostaAgenda } from "../agenda/tipos";
import { paraTarefa } from "../tarefas/regras";
import type { Tarefa } from "../tarefas/tipos";
import { ABERTURA, angulo, marcasDoDia as todas } from "./anel";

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

const marcasDoDia = (...a: Parameters<typeof todas>) => todas(...a).marcas;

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
  it("a tarefa aberta só passa depois da estimativa ou de 30 min, o que for maior; a feita, nunca", () => {
    const estado = (t: Partial<Tarefa>, agora: number | null) => marcasDoDia([tarefa(t)], null, HOJE, agora)[0].estado;
    const as = (h: number, m = 0) => h * 60 + m;
    expect(estado({}, null)).toBe("vem");
    expect([estado({}, as(9, 59)), estado({}, as(10)), estado({}, as(10, 29)), estado({}, as(10, 30))]).toEqual(["vem", "agora", "agora", "passou"]);
    expect([estado({ estMin: 10 }, as(10, 29)), estado({ estMin: 10 }, as(10, 30))]).toEqual(["agora", "passou"]);
    expect([estado({ estMin: 60 }, as(10, 59)), estado({ estMin: 60 }, as(11))]).toEqual(["agora", "passou"]);
    expect(estado({ feita: true, status: "feita", feito: HOJE }, as(20))).toBe("feita");
  });
  it("separa em faixas o que se sobrepõe", () => {
    const m = marcasDoDia([tarefa(), tarefa(), tarefa({ hora: "15:00" })], agenda([evento(), evento({ horaInicio: "10:30", horaFim: "12:00" }), evento({ horaInicio: "11:00", horaFim: "12:00" })]), HOJE, 0);
    expect(m.filter((x) => x.tipo === "evento").map((x) => x.faixa)).toEqual([0, 1, 0]);
    expect(m.filter((x) => x.tipo === "tarefa").map((x) => x.faixa)).toEqual([0, 1, 0]);
  });
  it("junta num +N o que não acha faixa, sem perder nada", () => {
    const eventos = Array.from({ length: 5 }, () => evento());
    const tarefas = [...Array.from({ length: 6 }, () => tarefa()), ...Array.from({ length: 4 }, () => tarefa({ hora: "18:00" }))];
    const { marcas, grupos } = todas(tarefas, agenda(eventos), HOJE, 0);
    expect(marcas).toHaveLength(3 + 3 + 3);
    expect(grupos.map((g) => [g.inicio, g.marcas.length])).toEqual([[600, 5], [1080, 1]]);
    const ids = [...marcas, ...grupos.flatMap((g) => g.marcas)].map((m) => m.id);
    expect(new Set(ids).size).toBe(15);
  });
  it("não põe duas marcas na mesma faixa e no mesmo lugar", () => {
    const { marcas } = todas(Array.from({ length: 12 }, (_, i) => tarefa({ hora: `10:${String(i * 5).padStart(2, "0")}` })), null, HOJE, 0);
    for (const a of marcas) for (const b of marcas) if (a !== b && a.faixa === b.faixa) expect(Math.abs(a.inicio - b.inicio)).toBeGreaterThanOrEqual(28);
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
