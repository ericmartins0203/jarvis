// As contas da página inicial. Puro: os números da home e os de /tarefas saem
// das mesmas funções.

import { minutosOcupados } from "../agenda/dia";
import type { Evento, RespostaAgenda } from "../agenda/tipos";
import { tarefasDoDia } from "../tarefas/calendario";
import { minutosDaHora, somarDias } from "../tarefas/datas";
import type { Tarefa } from "../tarefas/tipos";
import { grupoDe, ordenar } from "../tarefas/visao";

export interface ResumoDoDia {
  atrasadas: Tarefa[];
  /** Abertas para hoje: com horário primeiro, em ordem. */
  hoje: Tarefa[];
  feitasHoje: Tarefa[];
  estHojeMin: number;
  estAtrasadasMin: number;
  /** Quantas não têm estimativa (a carga real é maior). */
  hojeSemEstimativa: number;
  atrasadasSemEstimativa: number;
  /** Minutos com compromisso hoje. null = não dá para saber. */
  agendaMin: number | null;
}

const soma = (tarefas: Tarefa[]) => tarefas.reduce((s, t) => s + (t.estMin ?? 0), 0);

const semEstimativa = (tarefas: Tarefa[]) => tarefas.filter((t) => t.estMin === undefined).length;

/** A agenda respondeu (agora ou há pouco), então a ausência de evento quer dizer algo. */
export function agendaTemDados(agenda: RespostaAgenda | null): agenda is RespostaAgenda {
  return agenda?.estado === "conectada" || agenda?.estado === "demo";
}

export function resumirDia(tarefas: Tarefa[], agenda: RespostaAgenda | null, hoje: string): ResumoDoDia {
  const doDia = tarefasDoDia(tarefas, hoje);
  const abertas = doDia.filter((t) => !t.feita);
  const atrasadas = ordenar(tarefas.filter((t) => !t.feita && grupoDe(t, hoje) === "atrasadas"));
  return {
    atrasadas,
    hoje: abertas,
    feitasHoje: doDia.filter((t) => t.feita),
    estHojeMin: soma(abertas),
    estAtrasadasMin: soma(atrasadas),
    hojeSemEstimativa: semEstimativa(abertas),
    atrasadasSemEstimativa: semEstimativa(atrasadas),
    agendaMin: agendaTemDados(agenda) ? minutosOcupados(agenda.eventos, hoje) : null,
  };
}

/** O que está acontecendo ou ainda vem, em ordem. */
export function proximosEventos(eventos: Evento[], agora: { dia: string; min: number }, limite = 5): Evento[] {
  const acabou = (e: Evento) =>
    e.fim < agora.dia || (e.fim === agora.dia && !e.diaInteiro && e.horaFim !== undefined && minutosDaHora(e.horaFim) <= agora.min);
  const chave = (e: Evento) => `${e.inicio} ${e.horaInicio ?? ""}`;
  return eventos
    .filter((e) => !acabou(e))
    .sort((a, b) => chave(a).localeCompare(chave(b)))
    .slice(0, limite);
}

export interface ProximoDia {
  data: string;
  tarefas: number;
  estMin: number;
  eventos: number;
  feriado?: string;
}

/** Os próximos dias, a partir de amanhã. */
export function proximosDias(tarefas: Tarefa[], agenda: RespostaAgenda | null, hoje: string, dias = 7): ProximoDia[] {
  const { eventos, feriados } = agendaTemDados(agenda) ? agenda : { eventos: [], feriados: [] };
  return Array.from({ length: dias }, (_, i) => {
    const data = somarDias(hoje, i + 1);
    const doDia = tarefas.filter((t) => !t.feita && t.prazo === data);
    return {
      data,
      tarefas: doDia.length,
      estMin: soma(doDia),
      eventos: eventos.filter((e) => e.inicio <= data && (e.fim > data || (e.fim === data && !(e.horaFim === "00:00" && e.inicio < data)))).length,
      feriado: feriados.find((f) => f.data === data)?.nome,
    };
  });
}

/**
 * Quantas linhas de cada lista cabem na tela. Hoje e atrasadas dividem o espaço;
 * o que uma não usa, a outra aproveita. Sem limite de tela (celular), 5 e 8.
 */
export function repartirLinhas(cabem: number | null, atrasadas: number, hoje: number): { atrasadas: number; hoje: number } {
  if (cabem === null) return { atrasadas: Math.min(5, atrasadas), hoje: Math.min(8, hoje) };
  const deHoje = Math.min(hoje, 8, Math.max(Math.ceil(cabem / 2), cabem - atrasadas));
  return { atrasadas: Math.min(atrasadas, 5, Math.max(1, cabem - deHoje)), hoje: deHoje };
}
