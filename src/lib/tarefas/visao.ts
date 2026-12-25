// Recortes das tarefas para as telas. Funções puras: recebem a lista e o
// dia de hoje, devolvem dados prontos para desenhar.

import { diasEntre, inicioDaSemana, somarDias } from "./datas";
import type { Prioridade, Tarefa } from "./tipos";

export type Grupo = "atrasadas" | "hoje" | "amanha" | "proximos" | "depois" | "sem-prazo";

export const GRUPOS: { id: Grupo; titulo: string }[] = [
  { id: "atrasadas", titulo: "Atrasadas" },
  { id: "hoje", titulo: "Hoje" },
  { id: "amanha", titulo: "Amanhã" },
  { id: "proximos", titulo: "Próximos 7 dias" },
  { id: "depois", titulo: "Depois" },
  { id: "sem-prazo", titulo: "Sem prazo" },
];

const PESO_PRIO: Record<Prioridade, number> = { alta: 0, media: 1, baixa: 2 };

/**
 * A ordem da skill: prazo mais antigo primeiro, sem prazo no fim. No mesmo
 * dia, as com horário vêm primeiro, pela hora; depois, alta → baixa.
 */
export function ordenar(tarefas: Tarefa[]): Tarefa[] {
  return [...tarefas].sort((a, b) => {
    if (a.prazo !== b.prazo) {
      if (!a.prazo) return 1;
      if (!b.prazo) return -1;
      return a.prazo < b.prazo ? -1 : 1;
    }
    if (a.hora !== b.hora) {
      if (!a.hora) return 1;
      if (!b.hora) return -1;
      return a.hora < b.hora ? -1 : 1;
    }
    return PESO_PRIO[a.prio] - PESO_PRIO[b.prio] || a.ordem - b.ordem;
  });
}

export function grupoDe(t: Tarefa, hoje: string): Grupo {
  if (!t.prazo) return "sem-prazo";
  const d = diasEntre(hoje, t.prazo);
  if (d < 0) return "atrasadas";
  if (d === 0) return "hoje";
  if (d === 1) return "amanha";
  if (d <= 7) return "proximos";
  return "depois";
}

export function agruparPorPrazo(tarefas: Tarefa[], hoje: string) {
  const abertas = ordenar(tarefas.filter((t) => !t.feita));
  return GRUPOS.map((g) => {
    const itens = abertas.filter((t) => grupoDe(t, hoje) === g.id);
    return { ...g, itens, estMin: somaEst(itens) };
  }).filter((g) => g.itens.length > 0);
}

export function somaEst(tarefas: Tarefa[]): number {
  return tarefas.reduce((s, t) => s + (t.estMin ?? 0), 0);
}

export function concluidasRecentes(tarefas: Tarefa[], hoje: string, dias = 30): Tarefa[] {
  return tarefas
    .filter((t) => t.feita && (!t.feito || diasEntre(t.feito, hoje) <= dias))
    .sort((a, b) => (b.feito ?? "").localeCompare(a.feito ?? "") || a.ordem - b.ordem);
}

export interface Resumo {
  abertas: number;
  atrasadas: number;
  hoje: number;
  /** Atrasadas + hoje + próximos 7 dias. */
  semana: number;
  estSemanaMin: number;
  semEstimativaNaSemana: number;
  feitasEm7Dias: number;
}

export function resumir(tarefas: Tarefa[], hoje: string): Resumo {
  const abertas = tarefas.filter((t) => !t.feita);
  const naSemana = abertas.filter((t) => t.prazo && diasEntre(hoje, t.prazo) <= 7);
  return {
    abertas: abertas.length,
    atrasadas: abertas.filter((t) => grupoDe(t, hoje) === "atrasadas").length,
    hoje: abertas.filter((t) => grupoDe(t, hoje) === "hoje").length,
    semana: naSemana.length,
    estSemanaMin: somaEst(naSemana),
    semEstimativaNaSemana: naSemana.filter((t) => t.estMin === undefined).length,
    feitasEm7Dias: tarefas.filter(
      (t) => t.feita && t.feito && diasEntre(t.feito, hoje) >= 0 && diasEntre(t.feito, hoje) < 7,
    ).length,
  };
}

export interface DiaDaFaixa {
  data: string;
  abertas: Tarefa[];
  estMin: number;
  feitas: number;
}

/**
 * A faixa do topo: as atrasadas num bloco só e os próximos `dias` dias,
 * começando hoje, com a carga de cada um.
 */
export function faixaDoTempo(tarefas: Tarefa[], hoje: string, dias = 14) {
  const abertas = tarefas.filter((t) => !t.feita);
  const atrasadas = ordenar(abertas.filter((t) => grupoDe(t, hoje) === "atrasadas"));
  const lista: DiaDaFaixa[] = Array.from({ length: dias }, (_, i) => {
    const data = somarDias(hoje, i);
    const doDia = ordenar(abertas.filter((t) => t.prazo === data));
    return {
      data,
      abertas: doDia,
      estMin: somaEst(doDia),
      feitas: tarefas.filter((t) => t.feita && t.feito === data).length,
    };
  });
  return { atrasadas: { abertas: atrasadas, estMin: somaEst(atrasadas) }, dias: lista };
}

export interface DiaDaSemana {
  data: string;
  abertas: Tarefa[];
  feitas: Tarefa[];
  estMin: number;
}

/** Segunda a domingo da semana de `referencia`. */
export function semana(tarefas: Tarefa[], referencia: string): DiaDaSemana[] {
  const seg = inicioDaSemana(referencia);
  return Array.from({ length: 7 }, (_, i) => {
    const data = somarDias(seg, i);
    const abertas = ordenar(tarefas.filter((t) => !t.feita && t.prazo === data));
    return {
      data,
      abertas,
      feitas: tarefas.filter((t) => t.feita && t.feito === data),
      estMin: somaEst(abertas),
    };
  });
}

export interface Projeto {
  nome: string;
  abertas: Tarefa[];
  atrasadas: number;
  estMin: number;
  proximoPrazo?: string;
  feitasEm30Dias: number;
}

export const SEM_PROJETO = "sem projeto";

export function agruparPorProjeto(tarefas: Tarefa[], hoje: string): Projeto[] {
  const mapa = new Map<string, Tarefa[]>();
  for (const t of tarefas) {
    const chave = t.projeto ?? SEM_PROJETO;
    mapa.set(chave, [...(mapa.get(chave) ?? []), t]);
  }
  const projetos = [...mapa.entries()].map(([nome, lista]): Projeto => {
    const abertas = ordenar(lista.filter((t) => !t.feita));
    return {
      nome,
      abertas,
      atrasadas: abertas.filter((t) => grupoDe(t, hoje) === "atrasadas").length,
      estMin: somaEst(abertas),
      proximoPrazo: abertas.find((t) => t.prazo)?.prazo,
      feitasEm30Dias: concluidasRecentes(lista, hoje).length,
    };
  });
  // Quem tem atraso primeiro, depois o prazo mais perto; parados no fim.
  return projetos.sort((a, b) => {
    if (!!a.atrasadas !== !!b.atrasadas) return a.atrasadas ? -1 : 1;
    if (a.abertas.length === 0 || b.abertas.length === 0) {
      return b.abertas.length - a.abertas.length;
    }
    if (a.proximoPrazo !== b.proximoPrazo) {
      if (!a.proximoPrazo) return 1;
      if (!b.proximoPrazo) return -1;
      return a.proximoPrazo < b.proximoPrazo ? -1 : 1;
    }
    return a.nome.localeCompare(b.nome);
  });
}

export interface Filtro {
  projeto?: string;
  prio?: Prioridade;
  busca?: string;
  dia?: string;
}

function normalizar(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function filtrar(tarefas: Tarefa[], f: Filtro): Tarefa[] {
  const busca = f.busca?.trim() ? normalizar(f.busca.trim()) : undefined;
  return tarefas.filter((t) => {
    if (f.projeto && (t.projeto ?? SEM_PROJETO) !== f.projeto) return false;
    if (f.prio && t.prio !== f.prio) return false;
    if (f.dia && t.prazo !== f.dia) return false;
    if (busca && !normalizar(`${t.texto} ${t.projeto ?? ""}`).includes(busca)) return false;
    return true;
  });
}

export function nomesDeProjetos(tarefas: Tarefa[]): string[] {
  const nomes = new Set(tarefas.map((t) => t.projeto ?? SEM_PROJETO));
  return [...nomes].sort((a, b) =>
    a === SEM_PROJETO ? 1 : b === SEM_PROJETO ? -1 : a.localeCompare(b),
  );
}
