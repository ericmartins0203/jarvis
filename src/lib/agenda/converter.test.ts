import { describe, expect, it } from "vitest";
import { converterEvento, converterFeriados, noIntervalo, type EventoGoogle } from "./converter";

const FUSO = "America/Sao_Paulo";
const base: EventoGoogle = {
  id: "e1",
  status: "confirmed",
  summary: "Reunião fictícia",
  start: { dateTime: "2026-12-25T01:30:00Z" },
  end: { dateTime: "2026-12-25T03:00:00Z" },
};

describe("converterEvento", () => {
  it("põe o instante em UTC no dia e na hora daqui", () => {
    expect(converterEvento(base, FUSO)).toEqual({
      id: "e1", titulo: "Reunião fictícia", livre: false, diaInteiro: false,
      inicio: "2026-12-24", horaInicio: "22:30", fim: "2026-12-25", horaFim: "00:00",
    });
  });
  it("dia inteiro: o fim exclusivo do Google vira o último dia", () => {
    const um = { ...base, start: { date: "2026-12-24" }, end: { date: "2026-12-25" } };
    const tres = { ...base, start: { date: "2026-12-24" }, end: { date: "2026-12-27" } };
    expect(converterEvento(um, FUSO)).toMatchObject({ diaInteiro: true, inicio: "2026-12-24", fim: "2026-12-24" });
    expect(converterEvento(tres, FUSO)).toMatchObject({ inicio: "2026-12-24", fim: "2026-12-26" });
  });
  it("deixa fora cancelado, recusado e local de trabalho", () => {
    expect(converterEvento({ ...base, status: "cancelled" }, FUSO)).toBeNull();
    expect(converterEvento({ ...base, eventType: "workingLocation" }, FUSO)).toBeNull();
    expect(converterEvento({ ...base, attendees: [{ self: true, responseStatus: "declined" }] }, FUSO)).toBeNull();
  });
  it("mantém convite sem resposta, e recusa de outra pessoa não conta", () => {
    expect(converterEvento({ ...base, attendees: [{ self: true, responseStatus: "needsAction" }] }, FUSO)).not.toBeNull();
    expect(converterEvento({ ...base, attendees: [{ responseStatus: "declined" }] }, FUSO)).not.toBeNull();
  });
  it("sem título e livre", () => {
    expect(converterEvento({ ...base, summary: undefined, transparency: "transparent" }, FUSO)).toMatchObject({
      titulo: "(sem título)",
      livre: true,
    });
  });
  it("data quebrada não derruba a lista", () => {
    expect(converterEvento({ ...base, start: { dateTime: "ontem" } }, FUSO)).toBeNull();
    expect(converterEvento({ id: "x" }, FUSO)).toBeNull();
  });
});

it("feriados: só o dia e o nome", () => {
  expect(converterFeriados([{ start: { date: "2026-12-25" }, summary: "Natal" }, { summary: "sem data" }])).toEqual([
    { data: "2026-12-25", nome: "Natal" },
  ]);
});

it("corta os vizinhos que vieram pela folga do fuso", () => {
  const e = (inicio: string, fim: string) => ({ id: inicio, titulo: "x", diaInteiro: true, livre: false, inicio, fim });
  const lista = [e("2026-12-20", "2026-12-20"), e("2026-12-19", "2026-12-21"), e("2026-12-27", "2026-12-29"), e("2026-12-28", "2026-12-28")];
  expect(noIntervalo(lista, { de: "2026-12-21", ate: "2026-12-27" }).map((x) => x.id)).toEqual(["2026-12-19", "2026-12-27"]);
});
