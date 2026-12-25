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

/** Medidas, em px, do painel no computador (globals.css). Cada linha de tarefa tem uma linha de texto. */
export const ALTURA = {
  /** Tudo que não é a faixa do meio: cabeçalho, próximos dias, rodapé e margens. */
  fora: 258,
  /** Moldura e título de um painel. */
  painel: 48,
  vao: 12,
  linha: 56,
  /** O pé do Hoje ("Adicionar tarefa") e o "Ver as N" das atrasadas. */
  link: 40,
  concluidas: 44,
  evento: 50,
  avisoDaAgenda: 40,
  barra: 39,
  /** Espaço guardado embaixo da carga para o painel das horas da semana. */
  reserva: 105,
};

export interface OQueTem {
  atrasadas: number;
  hoje: number;
  /** Se há a linha "N concluídas hoje". */
  concluidas: boolean;
  /** Barras do painel de carga e se ele tem a nota "sem estimativa". */
  barras: number;
  notaDaCarga: boolean;
  avisoDaAgenda: boolean;
}
export interface Cabem {
  atrasadas: number;
  hoje: number;
  eventos: number;
}

/**
 * Quantas linhas cada lista mostra para o painel caber na janela; o resto fica
 * em "Ver as N". Hoje e atrasadas dividem o espaço, e o que uma não usa a outra
 * aproveita. `janela` null é o celular, onde rolar é o normal: 5, 8 e 5.
 */
export function oQueCabe(janela: number | null, t: OQueTem): Cabem {
  if (janela === null) return { atrasadas: Math.min(5, t.atrasadas), hoje: Math.min(8, t.hoje), eventos: 5 };
  const A = ALTURA;
  const coluna = janela - A.fora;
  const fixo = A.painel + A.link + (t.concluidas ? A.concluidas : 0) + (t.atrasadas ? A.painel + A.vao : 0);
  const repartir = (linhas: number) => {
    const hoje = Math.min(t.hoje, Math.max(Math.ceil(linhas / 2), linhas - t.atrasadas));
    return { hoje, atrasadas: Math.min(t.atrasadas, Math.max(1, linhas - hoje)) };
  };
  let tarefas = repartir(Math.max(2, Math.floor((coluna - fixo) / A.linha)));
  // Cortou as atrasadas: o "Ver as N" delas também ocupa lugar.
  if (tarefas.atrasadas < t.atrasadas) tarefas = repartir(Math.max(2, Math.floor((coluna - fixo - A.link) / A.linha)));
  const carga = A.painel + t.barras * A.barra + (t.notaDaCarga ? 28 : 0);
  const sobra = coluna - carga - A.vao - A.painel - (t.avisoDaAgenda ? A.avisoDaAgenda : 0);
  const comReserva = Math.floor((sobra - A.reserva) / A.evento);
  // Em janela baixa, a reserva cede lugar a pelo menos três eventos.
  const eventos = Math.max(comReserva, Math.min(3, Math.floor(sobra / A.evento)));
  return { ...tarefas, eventos: Math.max(1, Math.min(6, eventos)) };
}
