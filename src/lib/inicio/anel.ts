// O anel do dia: onde cada compromisso e cada tarefa com horário caem num
// mostrador de 24 h. Puro; os ângulos e as faixas saem daqui, o desenho não.

import { eventosDoDia } from "../agenda/dia";
import type { RespostaAgenda } from "../agenda/tipos";
import { horaDosMinutos, minutosDaHora } from "../tarefas/datas";
import type { Tarefa } from "../tarefas/tipos";
import { agendaTemDados } from "./resumo";

const DIA_MIN = 24 * 60;
/** Metade da abertura do mostrador, em graus a partir do topo: embaixo ficam os ombros do robô. */
export const ABERTURA = 128;

export interface Marca {
  id: string;
  tipo: "evento" | "tarefa";
  titulo: string;
  /** Minutos desde a meia-noite. */
  inicio: number;
  fim: number;
  /** "10:00 a 11:00", como se lê. */
  horario: string;
  estado: "feita" | "passou" | "agora" | "vem";
  /** 0 é a de fora; sobe quando duas coisas caem no mesmo trecho. */
  faixa: number;
}

/** Graus a partir do topo, no sentido do relógio. */
export const angulo = (min: number) => -ABERTURA + (Math.max(0, Math.min(DIA_MIN, min)) / DIA_MIN) * 2 * ABERTURA;

/** Põe cada marca na primeira faixa livre. Tarefa curta ainda ocupa o tamanho do losango. */
function emFaixas(marcas: Marca[], minimo: number, faixas: number): Marca[] {
  const ate: number[] = [];
  return marcas
    .sort((a, b) => a.inicio - b.inicio || b.fim - a.fim)
    .map((m) => {
      let f = ate.findIndex((t) => t <= m.inicio);
      if (f < 0) f = ate.length;
      f = Math.min(f, faixas - 1);
      ate[f] = Math.max(ate[f] ?? 0, m.inicio + minimo, m.tipo === "evento" ? m.fim : 0);
      return { ...m, faixa: f };
    });
}

/**
 * As marcas de hoje. `agora` em minutos, ou null antes de a página montar.
 * Tarefa aberta cujo horário (com a estimativa) já acabou "passou": é o vermelho do anel.
 */
export function marcasDoDia(tarefas: Tarefa[], agenda: RespostaAgenda | null, hoje: string, agora: number | null): Marca[] {
  const estado = (inicio: number, fim: number) => (agora === null || agora < inicio ? "vem" : agora < fim ? "agora" : "passou");
  const eventos = agendaTemDados(agenda) ? eventosDoDia(agenda.eventos, hoje).comHora : [];
  return [
    ...emFaixas(
      eventos.map((p) => ({
        id: `e-${p.evento.id}`,
        tipo: "evento" as const,
        titulo: p.evento.titulo,
        inicio: p.inicio,
        fim: p.fim,
        horario: `${p.continuaAntes ? "desde ontem" : p.evento.horaInicio} a ${p.continuaDepois ? "amanhã" : p.evento.horaFim}`,
        estado: estado(p.inicio, p.fim),
        faixa: 0,
      })),
      15,
      2,
    ),
    ...emFaixas(
      tarefas
        .filter((t) => t.hora && (t.feita ? t.feito === hoje && t.prazo === hoje : t.prazo === hoje))
        .map((t) => {
          const inicio = minutosDaHora(t.hora!);
          const fim = Math.min(DIA_MIN, inicio + (t.estMin ?? 0));
          return {
            id: `t-${t.id}`,
            tipo: "tarefa" as const,
            titulo: t.texto,
            inicio,
            fim,
            horario: t.estMin ? `${t.hora} a ${horaDosMinutos(fim)}` : t.hora!,
            estado: t.feita ? ("feita" as const) : estado(inicio, fim),
            faixa: 0,
          };
        }),
      25,
      3,
    ),
  ];
}
