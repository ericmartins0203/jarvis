// Regras das horas. Funções puras, usadas pelo banco e pela demo.

import { dividirPorDia } from "../../../atividade/calculo.mjs";
import { ehDataValida } from "../tarefas/datas";
import { lerEstimativa } from "../tarefas/parser";
import { limparTexto } from "../tarefas/texto";
import type { Cronometro, DadosHora, Decisao, Hora, Registrado } from "./tipos";

export const LIMITE_PROJETO = 120;
export const LIMITE_NOTA = 200;
export const MINUTOS_DO_DIA = 24 * 60;
/** Um cronômetro maior que isto provavelmente foi esquecido ligado: pede para conferir. */
export const CONFERIR_ACIMA_DE = 12 * 60;

const MINUTO = 60_000;

/** O nome como ele é guardado: sem caractere invisível e dentro do limite do banco. */
export function nomeDoProjeto(bruto: string): string {
  return [...limparTexto(bruto)].slice(0, LIMITE_PROJETO).join("").trim();
}

/** "Site" e "site" são o mesmo projeto para somar e para avisar de tempo em dobro. */
export function chave(projeto: string): string {
  return projeto.normalize("NFC").toLocaleLowerCase("pt-BR");
}

/** "1h30", "45m" ou "90" → minutos. */
export function lerDuracao(texto: string): number | undefined {
  const t = texto.trim();
  const min = /^\d+$/.test(t) ? Number(t) : lerEstimativa(t);
  return min !== undefined && Number.isSafeInteger(min) ? min : undefined;
}

/** Os campos do formulário, como chegam (texto puro). */
export interface Entrada {
  data?: string;
  projeto?: string;
  duracao?: string;
  nota?: string;
}
export type Erros = Partial<Record<keyof Entrada, string>>;
export type Validacao = { ok: true; dados: DadosHora } | { ok: false; erros: Erros };

export function validar(e: Entrada, hoje: string): Validacao {
  const erros: Erros = {};
  const data = e.data?.trim() ?? "";
  if (!ehDataValida(data)) erros.data = "Escolha o dia.";
  else if (data > hoje) erros.data = "Esse dia ainda não chegou.";

  const projeto = erroDeProjeto(e.projeto);
  if (projeto.erro) erros.projeto = projeto.erro;

  const duracao = e.duracao?.trim() ?? "";
  const minutos = lerDuracao(duracao);
  if (!duracao) erros.duracao = "Diga quanto tempo.";
  else if (minutos === undefined) erros.duracao = "Use 45m, 1h ou 1h30.";
  else if (minutos <= 0) erros.duracao = "Precisa ser maior que zero.";
  else if (minutos > MINUTOS_DO_DIA) erros.duracao = "Um dia tem 24h.";

  const nota = limparTexto(e.nota ?? "") || undefined;
  if (nota && nota.length > LIMITE_NOTA) erros.nota = `Até ${LIMITE_NOTA} caracteres.`;

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return { ok: true, dados: { data, projeto: projeto.nome, minutos: minutos!, nota } };
}

export function erroDeProjeto(bruto: string | undefined): { nome: string; erro?: string } {
  const nome = limparTexto(bruto ?? "");
  if (!nome) return { nome, erro: "Diga o projeto." };
  if (nome.length > LIMITE_PROJETO) return { nome, erro: `Até ${LIMITE_PROJETO} caracteres.` };
  return { nome };
}

/** Uma sugestão não muda de dia nem de projeto: a original voltaria a esperar e o tempo contaria em dobro. */
export function editada(antes: Hora, dados: DadosHora): DadosHora {
  return antes.origem === "sugestao" ? { ...dados, data: antes.data, projeto: antes.projeto } : dados;
}

export function mudouDeLugar(antes: DadosHora, depois: DadosHora): boolean {
  return antes.data !== depois.data || chave(antes.projeto) !== chave(depois.projeto);
}

/** O tempo corrido em minutos inteiros por dia. A soma é a do total: a virada não perde nem cria minuto. */
export function minutosPorDia(inicio: number, fim: number, fuso: string): { data: string; minutos: number }[] {
  let ms = 0;
  let contados = 0;
  return dividirPorDia(inicio, Math.max(inicio, fim), fuso)
    .map((p) => {
      ms += p.ms;
      const minutos = Math.floor(ms / MINUTO) - contados;
      contados += minutos;
      return { data: p.dia, minutos: Math.min(minutos, MINUTOS_DO_DIA) };
    })
    .filter((p) => p.minutos > 0);
}

export type Parada =
  | { tipo: "gravar"; linhas: DadosHora[] }
  /** Tempo demais para gravar sem perguntar. */
  | { tipo: "conferir"; minutos: number }
  /** O tempo informado passa do que o cronômetro correu. */
  | { tipo: "invalida"; minutos: number };

/** O que gravar ao parar. `corrigido` é quanto do tempo foi de trabalho, contado do começo. */
export function parada(c: Cronometro, agora: number, fuso: string, corrigido?: number): Parada {
  const inicio = Date.parse(c.inicio);
  const minutos = Math.max(0, Math.floor((agora - inicio) / MINUTO));
  if (corrigido === undefined && minutos > CONFERIR_ACIMA_DE) return { tipo: "conferir", minutos };
  if (corrigido !== undefined && (corrigido < 1 || corrigido > minutos)) return { tipo: "invalida", minutos };
  const fim = corrigido === undefined ? agora : inicio + corrigido * MINUTO;
  return { tipo: "gravar", linhas: minutosPorDia(inicio, fim, fuso).map((p) => ({ ...p, projeto: c.projeto })) };
}

/** Minutos do cronômetro (parado ou ainda correndo) e digitados nesse dia e projeto. */
export function jaLancado(horas: Hora[], c: Cronometro | null, d: { data: string; projeto: string }, agora: number, fuso: string): number {
  const mesmo = (x: { projeto: string }) => chave(x.projeto) === chave(d.projeto);
  const gravado = horas
    .filter((h) => h.origem !== "sugestao" && h.data === d.data && mesmo(h))
    .reduce((s, h) => s + h.minutos, 0);
  const correndo = c && mesmo(c) ? minutosPorDia(Date.parse(c.inicio), agora, fuso).find((p) => p.data === d.data)?.minutos ?? 0 : 0;
  return gravado + correndo;
}

/** Minutos de sugestão já confirmada nesse dia e projeto: lançar por cima somaria em dobro. */
export function jaConfirmado(horas: Hora[], d: { data: string; projeto: string }): number {
  return horas
    .filter((h) => h.origem === "sugestao" && h.data === d.data && chave(h.projeto) === chave(d.projeto))
    .reduce((s, h) => s + h.minutos, 0);
}

/** O registro ainda diz o que a tela mostrava, e o dia já acabou? */
export function confereComRegistro(decisoes: Decisao[], registrado: Registrado[], hoje: string): boolean {
  return decisoes.every(
    (d) => d.data < hoje && registrado.some((r) => r.data === d.data && r.projeto === d.projeto && r.minutos === d.minutos),
  );
}
