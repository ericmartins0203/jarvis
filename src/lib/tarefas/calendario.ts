// As contas do calendário: a grade do mês, onde cada bloco cai na semana e
// em que horário uma tarefa solta foi parar. Tudo puro, sem tela.

import type { ParteDeEvento } from "../agenda/dia";
import { diaDaSemana, diasEntre, horaDosMinutos, inicioDaSemana, minutosDaHora, somarDias } from "./datas";
import type { Tarefa } from "./tipos";
import { ordenar } from "./visao";

/** Duração mostrada para tarefa sem estimativa. */
export const DURACAO_PADRAO = 30;
/** Ao soltar, o horário encaixa de 15 em 15 minutos. */
export const PASSO = 15;
/** Abaixo disso o bloco não cabe o texto; ele é desenhado com esta altura. */
export const MINIMO_VISIVEL = 25;
const DIA_MIN = 24 * 60;

/** O primeiro dia do mês que fica `meses` depois do mês de `iso`. */
export function mesDeslocado(iso: string, meses: number): string {
  const [a, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + meses, 1)).toISOString().slice(0, 10);
}

/** Semanas inteiras (segunda a domingo) que cobrem o mês de `iso`. */
export function semanasDoMes(iso: string): string[][] {
  const primeiro = mesDeslocado(iso, 0);
  const ultimo = somarDias(mesDeslocado(iso, 1), -1);
  const inicio = inicioDaSemana(primeiro);
  const dow = diaDaSemana(ultimo);
  const total = diasEntre(inicio, ultimo) + 1 + (dow === 0 ? 0 : 7 - dow);
  return Array.from({ length: total / 7 }, (_, s) =>
    Array.from({ length: 7 }, (_, d) => somarDias(inicio, s * 7 + d)),
  );
}

/** Quantas semanas de `hoje` até a semana de `dia` (o deslocamento da vista Semana). */
export function semanasAte(hoje: string, dia: string): number {
  return diasEntre(inicioDaSemana(hoje), inicioDaSemana(dia)) / 7;
}

/** As tarefas de um dia: abertas pelo prazo, feitas pelo dia em que foram concluídas. */
export function tarefasDoDia(tarefas: Tarefa[], data: string): Tarefa[] {
  const abertas = tarefas.filter((t) => !t.feita && t.prazo === data);
  const comHora = abertas.filter((t) => t.hora).sort((a, b) => a.hora!.localeCompare(b.hora!));
  const semHora = ordenar(abertas.filter((t) => !t.hora));
  return [...comHora, ...semHora, ...tarefas.filter((t) => t.feita && t.feito === data)];
}

interface Lugar {
  /** Minutos desde a meia-noite. */
  inicio: number;
  fim: number;
  /** Lado a lado com quem se sobrepõe: a posição e em quantas partes o dia se divide ali. */
  coluna: number;
  colunas: number;
}

export interface Bloco extends Lugar {
  tarefa: Tarefa;
}

export interface BlocoDeAgenda extends Lugar {
  parte: ParteDeEvento;
}

/** Cada grupo encadeado por sobreposição divide a largura por igual. */
function distribuir(lugares: Lugar[]) {
  const emOrdem = [...lugares].sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
  let grupo: Lugar[] = [];
  let fimDoGrupo = -1;
  const fechar = () => {
    const colunas = Math.max(0, ...grupo.map((b) => b.coluna)) + 1;
    for (const b of grupo) b.colunas = colunas;
    grupo = [];
  };
  for (const b of emOrdem) {
    if (b.inicio >= fimDoGrupo) fechar();
    const ocupadas = new Set(grupo.filter((o) => o.fim > b.inicio).map((o) => o.coluna));
    while (ocupadas.has(b.coluna)) b.coluna++;
    grupo.push(b);
    fimDoGrupo = Math.max(fimDoGrupo, b.fim);
  }
  fechar();
}

/**
 * Separa o dia em blocos com horário e tarefas sem horário. Feita fica no
 * horário dela só se foi concluída no próprio dia; senão, vai para o topo.
 * Os compromissos da agenda (`partes`) dividem a largura com as tarefas.
 */
export function montarDia(
  tarefas: Tarefa[],
  data: string,
  partes: ParteDeEvento[] = [],
): { blocos: Bloco[]; compromissos: BlocoDeAgenda[]; semHora: Tarefa[] } {
  const doDia = tarefasDoDia(tarefas, data);
  const temLugar = (t: Tarefa) => Boolean(t.hora) && t.prazo === data;
  const blocos = doDia.filter(temLugar).map((tarefa): Bloco => {
    const inicio = minutosDaHora(tarefa.hora!);
    const fim = Math.min(DIA_MIN, inicio + Math.max(MINIMO_VISIVEL, tarefa.estMin ?? DURACAO_PADRAO));
    return { tarefa, inicio, fim, coluna: 0, colunas: 1 };
  });
  blocos.sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
  const compromissos = partes.map((parte): BlocoDeAgenda => {
    const fim = Math.min(DIA_MIN, Math.max(parte.fim, parte.inicio + MINIMO_VISIVEL));
    return { parte, inicio: parte.inicio, fim, coluna: 0, colunas: 1 };
  });
  distribuir([...blocos, ...compromissos]);

  return { blocos, compromissos, semHora: doDia.filter((t) => !temLugar(t)) };
}

/** De minutos soltos (posição do mouse) para um horário válido, no passo de 15 min. */
export function horaEncaixada(minutos: number, modo: "perto" | "baixo" = "perto"): string {
  const passos = modo === "perto" ? Math.round(minutos / PASSO) : Math.floor(minutos / PASSO);
  return horaDosMinutos(Math.min(DIA_MIN - PASSO, Math.max(0, passos * PASSO)));
}
