// O formato das tarefas que as telas usam, venham do banco, da demo ou do
// tarefas.md (no importador).

export type Prioridade = "alta" | "media" | "baixa";
export type Status = "a_fazer" | "fazendo" | "feita";

export const PRIORIDADES: Prioridade[] = ["alta", "media", "baixa"];
export const STATUS: { id: Status; nome: string }[] = [
  { id: "a_fazer", nome: "a fazer" },
  { id: "fazendo", nome: "fazendo" },
  { id: "feita", nome: "feita" },
];

export interface Tarefa {
  id: string;
  texto: string;
  status: Status;
  /** status === "feita". */
  feita: boolean;
  /** Dia da tarefa, AAAA-MM-DD. */
  prazo?: string;
  /** Horário de início, HH:MM. Só existe com prazo. */
  hora?: string;
  prio: Prioridade;
  projeto?: string;
  /** Estimativa como se escreve ("2h30"). */
  est?: string;
  /** Estimativa em minutos. */
  estMin?: number;
  /** Quantas vezes o prazo foi empurrado para frente. */
  adiada: number;
  /** Dia em que foi concluída, AAAA-MM-DD. */
  feito?: string;
  /** Campos que o formato não conhece, preservados como vieram. */
  extras: Record<string, string>;
  /** O que não deu para entender (só no tarefas.md). */
  avisos: string[];
  /** Desempate na ordenação: a linha no arquivo ou a ordem de criação. */
  ordem: number;
  /** Muda a cada gravação; serve para não sobrescrever o que mudou no meio. Só no que está guardado. */
  versao?: string;
}

/** O que a tela manda ao criar ou editar uma tarefa, já validado. */
export interface DadosTarefa {
  texto: string;
  prazo?: string;
  hora?: string;
  estMin?: number;
  prio: Prioridade;
  projeto?: string;
  status: Status;
}

/** Mudança parcial: campo ausente fica como está; null limpa. */
export interface Alteracao {
  texto?: string;
  prazo?: string | null;
  hora?: string | null;
  est?: string | null;
  prio?: Prioridade;
  projeto?: string | null;
  status?: Status;
}
