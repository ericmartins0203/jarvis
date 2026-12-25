// Do formato do Google para o das telas. Puro.

import { somarDias } from "../tarefas/datas";
import type { Evento, Feriado, Intervalo } from "./tipos";

interface Quando {
  /** Dia inteiro. No `end`, o Google manda o dia seguinte ao último. */
  date?: string;
  /** Com horário, RFC 3339. */
  dateTime?: string;
}

/** Só os campos que o app pede (veja CAMPOS em google.ts). */
export interface EventoGoogle {
  id?: string;
  status?: string;
  summary?: string;
  start?: Quando;
  end?: Quando;
  transparency?: string;
  eventType?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
}

/** O dia e a hora de um instante no fuso do JARVIS. */
function noFuso(instante: string, fuso: string): { dia: string; hora: string } | null {
  const d = new Date(instante);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: fuso,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

/** null = não mostrar: cancelado, recusado por você, local de trabalho ou sem data. */
export function converterEvento(b: EventoGoogle, fuso: string): Evento | null {
  if (!b.id || b.status === "cancelled" || b.eventType === "workingLocation") return null;
  if (b.attendees?.some((a) => a.self && a.responseStatus === "declined")) return null;
  const base = { id: b.id, titulo: b.summary?.trim() || "(sem título)", livre: b.transparency === "transparent" };

  if (b.start?.date && b.end?.date) {
    const ultimo = somarDias(b.end.date, -1);
    return { ...base, diaInteiro: true, inicio: b.start.date, fim: ultimo < b.start.date ? b.start.date : ultimo };
  }
  if (b.start?.dateTime && b.end?.dateTime) {
    const i = noFuso(b.start.dateTime, fuso);
    const f = noFuso(b.end.dateTime, fuso);
    if (!i || !f) return null;
    return { ...base, diaInteiro: false, inicio: i.dia, fim: f.dia, horaInicio: i.hora, horaFim: f.hora };
  }
  return null;
}

export function converterFeriados(brutos: EventoGoogle[]): Feriado[] {
  return brutos.flatMap((b) =>
    b.start?.date && b.summary && b.status !== "cancelled" ? [{ data: b.start.date, nome: b.summary.trim() }] : [],
  );
}

export function noIntervalo(eventos: Evento[], i: Intervalo): Evento[] {
  return eventos.filter((e) => e.fim >= i.de && e.inicio <= i.ate);
}
