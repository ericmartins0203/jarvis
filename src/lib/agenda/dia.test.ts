import { describe, expect, it } from "vitest";
import { eventosDoDia, horarioNoTopo, minutosOcupados } from "./dia";
import type { Evento } from "./tipos";

const DIA = "2026-12-24";
let n = 0;
function evento(d: Partial<Evento> = {}): Evento {
  return { id: `e${++n}`, titulo: "Reunião", diaInteiro: false, livre: false, inicio: DIA, fim: DIA, horaInicio: "09:00", horaFim: "10:00", ...d };
}

describe("eventos do dia", () => {
  it("parte em dois o que cruza a meia-noite", () => {
    const e = evento({ fim: "2026-12-25", horaInicio: "22:00", horaFim: "01:30" });
    expect(eventosDoDia([e], DIA).comHora).toMatchObject([{ inicio: 1320, fim: 1440, continuaAntes: false, continuaDepois: true }]);
    expect(eventosDoDia([e], "2026-12-25").comHora).toMatchObject([{ inicio: 0, fim: 90, continuaAntes: true, continuaDepois: false }]);
  });
  it("terminar às 00:00 não toca o dia seguinte", () => {
    const e = evento({ fim: "2026-12-25", horaInicio: "22:00", horaFim: "00:00" });
    expect(eventosDoDia([e], DIA).comHora).toMatchObject([{ fim: 1440, continuaDepois: false }]);
    expect(eventosDoDia([e], "2026-12-25")).toEqual({ comHora: [], noTopo: [] });
  });
  it("põe no topo o dia inteiro e o que dura 24 h ou mais", () => {
    const ferias = evento({ diaInteiro: true, fim: "2026-12-26", horaInicio: undefined, horaFim: undefined });
    const longo = evento({ fim: "2026-12-25", horaInicio: "09:00", horaFim: "09:00" });
    expect(eventosDoDia([ferias, longo], DIA)).toEqual({ comHora: [], noTopo: [ferias, longo] });
    expect(eventosDoDia([ferias], "2026-12-26").noTopo).toEqual([ferias]);
    expect(eventosDoDia([ferias], "2026-12-27").noTopo).toEqual([]);
  });
});

it("no topo, diz a hora só no primeiro e no último dia", () => {
  const e = evento({ inicio: "2026-12-24", fim: "2026-12-26", horaInicio: "22:00", horaFim: "06:00" });
  expect(["2026-12-24", "2026-12-25", "2026-12-26"].map((d) => horarioNoTopo(e, d))).toEqual(["desde 22:00", null, "até 06:00"]);
  expect(horarioNoTopo(evento({ diaInteiro: true, horaInicio: undefined, horaFim: undefined }), DIA)).toBeNull();
});

it("soma o ocupado sem repetir sobreposição, livre nem dia inteiro", () => {
  const lista = [
    evento({ horaInicio: "09:00", horaFim: "11:00" }),
    evento({ horaInicio: "10:00", horaFim: "10:30" }),
    evento({ horaInicio: "10:30", horaFim: "11:30" }),
    evento({ horaInicio: "15:00", horaFim: "16:00", livre: true }),
    evento({ diaInteiro: true, horaInicio: undefined, horaFim: undefined }),
  ];
  expect(minutosOcupados(lista, DIA)).toBe(150);
});
