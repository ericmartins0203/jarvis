// Regras das mudanças nas tarefas. Funções puras, usadas pelo banco e pela
// demo: o que a tela manda vira DadosTarefa válidos, e cada mudança calcula
// o "adiada" e o dia de conclusão do mesmo jeito que a skill `tarefas`.

import { ehDataValida, ehHoraValida } from "./datas";
import { formatarMinutos, lerEstimativa } from "./parser";
import { PRIORIDADES, STATUS, type Alteracao, type DadosTarefa, type Prioridade, type Status, type Tarefa } from "./tipos";

/** Os campos do formulário, como chegam (texto puro). */
export interface Entrada {
  texto?: string;
  prazo?: string;
  hora?: string;
  est?: string;
  prio?: string;
  projeto?: string;
  status?: string;
}

export type Erros = Partial<Record<keyof Entrada, string>>;

export type Validacao = { ok: true; dados: DadosTarefa } | { ok: false; erros: Erros };

export const LIMITE_TEXTO = 500;
export const LIMITE_PROJETO = 60;
/** Um bloco maior que um dia de trabalho é sinal de que a tarefa precisa ser quebrada. */
export const LIMITE_EST_MIN = 12 * 60;

function limpo(v: string | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

export function validar(e: Entrada): Validacao {
  const erros: Erros = {};

  const texto = limpo(e.texto)?.replace(/\s+/g, " ");
  if (!texto) erros.texto = "Escreva o que fazer.";
  else if (texto.length > LIMITE_TEXTO) erros.texto = `Até ${LIMITE_TEXTO} caracteres.`;

  const prazo = limpo(e.prazo);
  if (prazo && !ehDataValida(prazo)) erros.prazo = "Use uma data válida.";

  const hora = limpo(e.hora);
  if (hora && !ehHoraValida(hora)) erros.hora = "Use um horário como 09:30.";
  else if (hora && !prazo) erros.hora = "Escolha o dia antes do horário.";

  const estBruta = limpo(e.est);
  let estMin: number | undefined;
  if (estBruta) {
    estMin = /^\d+$/.test(estBruta) ? Number(estBruta) : lerEstimativa(estBruta);
    if (estMin === undefined) erros.est = "Use 30m, 1h ou 2h30.";
    else if (estMin <= 0) erros.est = "A estimativa precisa ser maior que zero.";
    else if (estMin > LIMITE_EST_MIN) erros.est = "Mais de 12h: vale quebrar em tarefas menores.";
  }

  const prio = (limpo(e.prio) ?? "media") as Prioridade;
  if (!PRIORIDADES.includes(prio)) erros.prio = "Escolha alta, média ou baixa.";

  const projeto = limpo(e.projeto);
  if (projeto && projeto.length > LIMITE_PROJETO) erros.projeto = `Até ${LIMITE_PROJETO} caracteres.`;

  const status = (limpo(e.status) ?? "a_fazer") as Status;
  if (!STATUS.some((s) => s.id === status)) erros.status = "Status desconhecido.";

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return { ok: true, dados: { texto: texto!, prazo, hora, estMin, prio, projeto, status } };
}

/** Os dados editáveis de uma tarefa que já existe (para concluir, reabrir, mover). */
export function dadosDe(t: Tarefa): DadosTarefa {
  return {
    texto: t.texto,
    prazo: t.prazo,
    hora: t.hora,
    estMin: t.estMin,
    prio: t.prio,
    projeto: t.projeto,
    status: t.status,
  };
}

/** O estado gravado: os dados mais o que a regra calcula. */
export interface Estado extends DadosTarefa {
  adiada: number;
  feito?: string;
}

/**
 * Aplica `dados` sobre a tarefa `antes` (ou cria, se não houver):
 * - empurrar o prazo para frente numa tarefa aberta conta como adiar;
 * - ao concluir, o dia de conclusão é hoje (e não muda se já estava feita);
 * - ao reabrir, o dia de conclusão some.
 */
export function aplicar(antes: Tarefa | undefined, dados: DadosTarefa, hoje: string): Estado {
  let adiada = antes?.adiada ?? 0;
  if (antes?.prazo && dados.prazo && dados.prazo > antes.prazo && !antes.feita && dados.status !== "feita") {
    adiada += 1;
  }
  const feito = dados.status === "feita" ? (antes?.feita && antes.feito ? antes.feito : hoje) : undefined;
  return { ...dados, hora: dados.prazo ? dados.hora : undefined, adiada, feito };
}

export function concluida(t: Tarefa, hoje: string): Estado {
  return aplicar(t, { ...dadosDe(t), status: "feita" }, hoje);
}

export function reaberta(t: Tarefa, hoje: string): Estado {
  return aplicar(t, { ...dadosDe(t), status: "a_fazer" }, hoje);
}

/** Muda só o dia e o horário (arrastar no calendário). */
export function movida(t: Tarefa, prazo: string | undefined, hora: string | undefined, hoje: string): Estado {
  return aplicar(t, { ...dadosDe(t), prazo, hora }, hoje);
}

/** Uma mudança parcial que, somada à tarefa, não passa na validação. */
export class AlteracaoInvalida extends Error {
  constructor(readonly erros: Erros) {
    super("Alteração inválida.");
    this.name = "AlteracaoInvalida";
  }
}

export const PRAZO_NO_PASSADO = "Esse dia já passou.";

/**
 * Mescla uma mudança parcial na tarefa e valida o resultado como o formulário.
 * Tirar o dia tira também o horário. Um prazo novo não pode estar no passado;
 * o que já estava atrasado pode continuar.
 */
export function alterada(t: Tarefa, a: Alteracao, hoje: string): Estado {
  const campo = (novo: string | null | undefined, atual: string | undefined) => (novo === undefined ? atual : (novo ?? undefined));
  const prazo = campo(a.prazo, t.prazo);
  const v = validar({
    texto: a.texto ?? t.texto,
    prazo,
    hora: campo(a.hora, prazo ? t.hora : undefined),
    est: campo(a.est, t.estMin?.toString()),
    prio: a.prio ?? t.prio,
    projeto: campo(a.projeto, t.projeto),
    status: a.status ?? t.status,
  });
  if (!v.ok) throw new AlteracaoInvalida(v.erros);
  if (v.dados.prazo && v.dados.prazo !== t.prazo && v.dados.prazo < hoje) {
    throw new AlteracaoInvalida({ prazo: PRAZO_NO_PASSADO });
  }
  return aplicar(t, v.dados, hoje);
}

/** Monta a Tarefa que as telas usam a partir do estado gravado. */
export function paraTarefa(id: string, ordem: number, e: Estado, extras: Record<string, string> = {}): Tarefa {
  return {
    id,
    ordem,
    texto: e.texto,
    status: e.status,
    feita: e.status === "feita",
    prazo: e.prazo,
    hora: e.hora,
    prio: e.prio,
    projeto: e.projeto,
    estMin: e.estMin,
    est: e.estMin ? formatarMinutos(e.estMin) : undefined,
    adiada: e.adiada,
    feito: e.feito,
    extras,
    avisos: [],
  };
}
