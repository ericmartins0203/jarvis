// O pedaço de cada evento que cai num dia. Puro, sem tela.

import { diasEntre, minutosDaHora } from "../tarefas/datas";
import type { Evento } from "./tipos";

const DIA_MIN = 24 * 60;

export interface ParteDeEvento {
  evento: Evento;
  /** Minutos desde a meia-noite deste dia. */
  inicio: number;
  fim: number;
  continuaAntes: boolean;
  continuaDepois: boolean;
}

/** Dia inteiro, ou com horário mas de 24 h para cima: vai no topo do dia, não na grade. */
function vaiNoTopo(e: Evento): boolean {
  if (e.diaInteiro || !e.horaInicio || !e.horaFim) return true;
  const duracao = diasEntre(e.inicio, e.fim) * DIA_MIN + minutosDaHora(e.horaFim) - minutosDaHora(e.horaInicio);
  return duracao >= DIA_MIN;
}

/** Do que vai no topo mas tem horário: "desde 22:00" no primeiro dia, "até 06:00" no último. */
export function horarioNoTopo(e: Evento, data: string): string | null {
  if (e.diaInteiro) return null;
  if (data === e.inicio && e.horaInicio !== "00:00") return `desde ${e.horaInicio}`;
  if (data === e.fim) return `até ${e.horaFim}`;
  return null;
}

/** Os eventos de um dia. O que cruza a meia-noite vira uma parte em cada dia. */
export function eventosDoDia(eventos: Evento[], data: string): { comHora: ParteDeEvento[]; noTopo: Evento[] } {
  const comHora: ParteDeEvento[] = [];
  const noTopo: Evento[] = [];
  for (const evento of eventos) {
    if (evento.inicio > data || evento.fim < data) continue;
    const continuaAntes = evento.inicio < data;
    const continuaDepois = evento.fim > data && !(evento.horaFim === "00:00" && diasEntre(data, evento.fim) === 1);
    // Terminar às 00:00 não toca o dia seguinte.
    if (continuaAntes && evento.fim === data && evento.horaFim === "00:00") continue;
    if (vaiNoTopo(evento)) {
      noTopo.push(evento);
      continue;
    }
    comHora.push({
      evento,
      inicio: continuaAntes ? 0 : minutosDaHora(evento.horaInicio!),
      fim: evento.fim > data ? DIA_MIN : minutosDaHora(evento.horaFim!),
      continuaAntes,
      continuaDepois,
    });
  }
  comHora.sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
  return { comHora, noTopo };
}

/** Minutos com compromisso no dia, sem contar duas vezes o que se sobrepõe. */
export function minutosOcupados(eventos: Evento[], data: string): number {
  const { comHora } = eventosDoDia(eventos.filter((e) => !e.livre), data);
  let total = 0;
  let ate = 0;
  for (const p of comHora) {
    total += Math.max(0, p.fim - Math.max(p.inicio, ate));
    ate = Math.max(ate, p.fim);
  }
  return total;
}
