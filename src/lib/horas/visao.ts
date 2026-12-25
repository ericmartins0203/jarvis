// O que as telas mostram: a semana em grade, as sugestões que esperam e o
// resumo da home. Puro; as contas da home e de /horas são as mesmas.

import { inicioDaSemana, somarDias } from "../tarefas/datas";
import { chave, jaLancado, lugar } from "./regras";
import type { Cronometro, Hora, Registrado, Sugestao } from "./tipos";

/** Quantas semanas antes da atual ainda são lembradas quando têm sugestão esperando. */
export const SEMANAS_LEMBRADAS = 4;

export interface Situacao {
  horas: Hora[];
  tempos: Registrado[];
  cronometro: Cronometro | null;
  hoje: string;
  agora: number;
  fuso: string;
}

export interface Celula {
  /** Confirmado, cronometrado e digitado. */
  confirmado: number;
  /** Sugestões de um dia encerrado, ainda sem decisão. */
  esperando: number;
  /** O que o registro diz de hoje, até agora. */
  parcial: number;
}

export interface LinhaDaGrade {
  projeto: string;
  dias: Celula[];
  total: number;
}

export interface Semana {
  /** De segunda a domingo. */
  dias: string[];
  linhas: LinhaDaGrade[];
  totalPorDia: number[];
  total: number;
  sugestoes: Sugestao[];
  /** As sugestões que já têm decisão, inclusive as descartadas. */
  decididas: Hora[];
  hojeAteAgora: Registrado[];
  descartadas: Hora[];
  /** O que conta no total, por dia. */
  lancamentos: Hora[];
  /** Tudo que o registro diz da semana, decidido ou não. */
  registrado: Registrado[];
}

const porDiaETempo = (a: Registrado, b: Registrado) =>
  a.data.localeCompare(b.data) || b.minutos - a.minutos || a.projeto.localeCompare(b.projeto, "pt-BR");

/** Os dias encerrados do registro que ainda não têm decisão. */
export function sugestoesEsperando({ horas, tempos, cronometro, hoje, agora, fuso }: Situacao): Sugestao[] {
  const decididas = new Set(horas.filter((h) => h.origem === "sugestao").map(lugar));
  return tempos
    .filter((t) => t.data < hoje && !decididas.has(lugar(t)))
    .sort(porDiaETempo)
    .map((t) => ({ ...t, jaLancado: jaLancado(horas, cronometro, t, agora, fuso) }));
}

export function montarSemana(segunda: string, tudo: Situacao): Semana {
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const daSemana = <T extends { data: string }>(lista: T[]) => lista.filter((x) => x.data >= dias[0] && x.data <= dias[6]);
  const s: Situacao = { ...tudo, horas: daSemana(tudo.horas), tempos: daSemana(tudo.tempos) };
  const sugestoes = sugestoesEsperando(s);
  const hojeAteAgora = s.tempos.filter((t) => t.data === s.hoje).sort(porDiaETempo);
  const lancamentos = s.horas.filter((h) => h.minutos > 0);

  const linhas = new Map<string, LinhaDaGrade>();
  const somar = (x: Registrado, campo: keyof Celula) => {
    const k = chave(x.projeto);
    if (!linhas.has(k)) {
      linhas.set(k, { projeto: x.projeto, dias: dias.map(() => ({ confirmado: 0, esperando: 0, parcial: 0 })), total: 0 });
    }
    const linha = linhas.get(k)!;
    linha.dias[dias.indexOf(x.data)][campo] += x.minutos;
    if (campo === "confirmado") linha.total += x.minutos;
  };
  for (const h of lancamentos) somar(h, "confirmado");
  for (const t of sugestoes) somar(t, "esperando");
  for (const t of hojeAteAgora) somar(t, "parcial");

  const ordenadas = [...linhas.values()].sort((a, b) => b.total - a.total || a.projeto.localeCompare(b.projeto, "pt-BR"));
  const totalPorDia = dias.map((_, i) => ordenadas.reduce((soma, l) => soma + l.dias[i].confirmado, 0));
  return {
    dias,
    linhas: ordenadas,
    totalPorDia,
    total: totalPorDia.reduce((a, b) => a + b, 0),
    sugestoes,
    decididas: s.horas.filter((h) => h.origem === "sugestao"),
    hojeAteAgora,
    descartadas: s.horas.filter((h) => h.minutos === 0).sort(porDiaETempo),
    lancamentos,
    registrado: s.tempos,
  };
}

/**
 * As linhas da lista de sugestões enquanto a tela está aberta. Quem já apareceu
 * não sai nem muda de lugar, para o segundo clique de um duplo clique não cair
 * em outra; só o número acompanha o registro. O que é novo entra no fim.
 */
export function manterNoLugar(naTela: Sugestao[], esperando: Sugestao[]): Sugestao[] {
  const novas = new Map(esperando.map((s) => [lugar(s), s]));
  const linhas = naTela.map((s) => {
    const nova = novas.get(lugar(s));
    novas.delete(lugar(s));
    return nova ?? s;
  });
  return [...linhas, ...novas.values()];
}

export interface SemanaEsperando {
  semana: string;
  sugestoes: number;
}

/** As semanas com sugestão sem decisão, da mais antiga para a mais nova. */
export function semanasEsperando(s: Situacao): SemanaEsperando[] {
  const conta = new Map<string, number>();
  for (const { data } of sugestoesEsperando(s)) {
    const semana = inicioDaSemana(data);
    conta.set(semana, (conta.get(semana) ?? 0) + 1);
  }
  return [...conta].map(([semana, sugestoes]) => ({ semana, sugestoes })).sort((a, b) => a.semana.localeCompare(b.semana));
}

/** As semanas que a tela acompanha: a atual e as lembradas antes dela. */
export function semanasAcompanhadas(hoje: string): string[] {
  const atual = inicioDaSemana(hoje);
  return Array.from({ length: SEMANAS_LEMBRADAS + 1 }, (_, i) => somarDias(atual, -7 * (SEMANAS_LEMBRADAS - i)));
}

export interface ResumoDeHoras {
  /** Confirmado na semana de hoje, no total e por projeto (do maior para o menor). */
  total: number;
  projetos: { projeto: string; minutos: number }[];
  /** Sugestões sem decisão nas semanas acompanhadas, e a semana da mais antiga. */
  esperando: number;
  semanaEsperando?: string;
  cronometro: Cronometro | null;
  /** O registro foi configurado, mas não deu para ler. */
  registroFalhou: boolean;
}

export function resumirHoras(s: Situacao, registroFalhou = false): ResumoDeHoras {
  const semana = montarSemana(inicioDaSemana(s.hoje), s);
  const esperando = semanasEsperando(s);
  return {
    total: semana.total,
    projetos: semana.linhas.filter((l) => l.total > 0).map((l) => ({ projeto: l.projeto, minutos: l.total })),
    esperando: esperando.reduce((soma, e) => soma + e.sugestoes, 0),
    semanaEsperando: esperando[0]?.semana,
    cronometro: s.cronometro,
    registroFalhou,
  };
}
