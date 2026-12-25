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

/** Quando não há mais faixa livre, o que sobra naquele trecho vira um "+N". */
export interface Grupo {
  id: string;
  tipo: "mais";
  inicio: number;
  marcas: Marca[];
}

/** Sem estimativa (ou com uma menor), a tarefa ainda tem esta folga antes de contar como passada. */
const FOLGA_MIN = 30;
const FAIXAS = { evento: 3, tarefa: 3 };
/** Tempo que o desenho ocupa, mesmo quando a coisa dura menos. */
const MINIMO = { evento: 15, tarefa: 28 };

/** Põe cada marca na primeira faixa livre; as que não acham lugar voltam em `sobra`. */
function emFaixas(marcas: Marca[], tipo: Marca["tipo"]): { cabem: Marca[]; sobra: Marca[] } {
  const ate: number[] = Array(FAIXAS[tipo]).fill(0);
  const cabem: Marca[] = [];
  const sobra: Marca[] = [];
  for (const m of [...marcas].sort((a, b) => a.inicio - b.inicio || b.fim - a.fim)) {
    const faixa = ate.findIndex((t) => t <= m.inicio);
    if (faixa < 0) {
      sobra.push(m);
      continue;
    }
    ate[faixa] = Math.max(m.inicio + MINIMO[tipo], tipo === "evento" ? m.fim : 0);
    cabem.push({ ...m, faixa });
  }
  return { cabem, sobra };
}

/** Junta as sobras próximas: dois "+N" nunca ficam um em cima do outro. */
function agrupar(sobra: Marca[]): Grupo[] {
  const grupos: Grupo[] = [];
  for (const m of sobra.sort((a, b) => a.inicio - b.inicio)) {
    const ultimo = grupos.at(-1);
    if (ultimo && m.inicio - ultimo.inicio < 60) ultimo.marcas.push(m);
    else grupos.push({ id: `mais-${m.id}`, tipo: "mais", inicio: m.inicio, marcas: [m] });
  }
  return grupos;
}

/**
 * As marcas de hoje. `agora` em minutos, ou null antes de a página montar.
 * Tarefa aberta "passou" depois da estimativa ou da folga, o que for maior. É
 * aviso, não atraso: atrasada, no JARVIS, é só a de dias anteriores.
 */
export function marcasDoDia(tarefas: Tarefa[], agenda: RespostaAgenda | null, hoje: string, agora: number | null): { marcas: Marca[]; grupos: Grupo[] } {
  const estado = (inicio: number, fim: number) => (agora === null || agora < inicio ? "vem" : agora < fim ? "agora" : "passou");
  const eventos = emFaixas(
    (agendaTemDados(agenda) ? eventosDoDia(agenda.eventos, hoje).comHora : []).map((p) => ({
      id: `e-${p.evento.id}`,
      tipo: "evento",
      titulo: p.evento.titulo,
      inicio: p.inicio,
      fim: p.fim,
      horario: `${p.continuaAntes ? "desde ontem" : p.evento.horaInicio} a ${p.continuaDepois ? "amanhã" : p.evento.horaFim}`,
      estado: estado(p.inicio, p.fim),
      faixa: 0,
    })),
    "evento",
  );
  const comHora = emFaixas(
    tarefas
      .filter((t) => t.hora && t.prazo === hoje && (!t.feita || t.feito === hoje))
      .map((t) => {
        const inicio = minutosDaHora(t.hora!);
        const fim = Math.min(DIA_MIN, inicio + (t.estMin ?? 0));
        return {
          id: `t-${t.id}`,
          tipo: "tarefa",
          titulo: t.texto,
          inicio,
          fim,
          horario: t.estMin ? `${t.hora} a ${horaDosMinutos(fim)}` : t.hora!,
          estado: t.feita ? "feita" : estado(inicio, inicio + Math.max(FOLGA_MIN, t.estMin ?? 0)),
          faixa: 0,
        };
      }),
    "tarefa",
  );
  return { marcas: [...eventos.cabem, ...comHora.cabem], grupos: agrupar([...eventos.sobra, ...comHora.sobra]) };
}
