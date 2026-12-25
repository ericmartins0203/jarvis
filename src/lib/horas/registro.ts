// Lê o registro de atividade (docs/atividade.md), só leitura e só os meses
// pedidos. Nunca lança: o que der errado vira um `estado`, e sem certeza não há
// sugestão. Nada daqui vai para o banco nem para o log.

import { readdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { calcularTempos, DIA, lerEventos, type EventoDeAtividade } from "../../../atividade/calculo.mjs";
import { somarDias } from "../tarefas/datas";
import { chave, MINUTOS_DO_DIA, nomeDoProjeto } from "./regras";
import type { EstadoDoRegistro, Registrado } from "./tipos";

export interface Registro {
  estado: EstadoDoRegistro;
  /** Linhas que não deu para entender, nos meses lidos. */
  ilegiveis: number;
  tempos: Registrado[];
}

type Conteudo = ReturnType<typeof lerEventos>;

/** Um mês só é lido de novo quando o arquivo muda. Guarda os últimos usados. */
const lidos = new Map<string, { marca: string; conteudo: Promise<Conteudo> }>();
const MESES_GUARDADOS = 6;

/** Os nomes entram como o banco os guarda; o que não sobra nome nenhum é ilegível. */
function comNomesLimpos({ eventos, ilegiveis }: Conteudo): Conteudo {
  const nomes = new Map<string, string>();
  const limpos: EventoDeAtividade[] = [];
  for (const e of eventos) {
    let projeto = nomes.get(e.projeto);
    if (projeto === undefined) nomes.set(e.projeto, (projeto = nomeDoProjeto(e.projeto)));
    if (projeto) limpos.push({ ...e, projeto });
  }
  return { eventos: limpos, ilegiveis: ilegiveis + eventos.length - limpos.length };
}

async function lerMes(arquivo: string): Promise<Conteudo> {
  const { mtimeMs, size } = await stat(arquivo);
  const marca = `${mtimeMs} ${size}`;
  let guardado = lidos.get(arquivo);
  if (guardado?.marca !== marca) {
    guardado = { marca, conteudo: readFile(arquivo, "utf8").then((texto) => comNomesLimpos(lerEventos(texto))) };
  }
  // Volta para o fim da fila; o primeiro é o usado há mais tempo.
  lidos.delete(arquivo);
  lidos.set(arquivo, guardado);
  if (lidos.size > MESES_GUARDADOS) lidos.delete(lidos.keys().next().value!);
  try {
    return await guardado.conteudo;
  } catch (erro) {
    lidos.delete(arquivo);
    throw erro;
  }
}

/** "Site" e "site" são o mesmo projeto, e o tempo dos dois se junta: vale o nome que aparece primeiro. */
function comUmNomeSo(eventos: EventoDeAtividade[]): EventoDeAtividade[] {
  const primeiros = new Map<string, string>();
  const nomes = new Map<string, string>();
  return eventos.map((e) => {
    if (!nomes.has(e.projeto)) {
      const k = chave(e.projeto);
      if (!primeiros.has(k)) primeiros.set(k, e.projeto);
      nomes.set(e.projeto, primeiros.get(k)!);
    }
    return { ...e, projeto: nomes.get(e.projeto)! };
  });
}

/**
 * O tempo por dia e projeto de uma semana, a partir dos eventos dela com um dia
 * de folga de cada lado. É sempre a mesma conta para a mesma semana: o número
 * que a tela mostra é o que o servidor confere.
 */
export function temposDaSemana(eventos: EventoDeAtividade[], segunda: string, agora: number, fuso: string): Registrado[] {
  const de = Date.parse(segunda) - 2 * DIA;
  const ate = Date.parse(segunda) + 9 * DIA;
  const domingo = somarDias(segunda, 6);
  const daSemana = eventos.filter((e) => e.instante >= de && e.instante < ate && e.instante <= agora);
  return [...calcularTempos(comUmNomeSo(daSemana), { fuso, agora })]
    .filter(([data]) => data >= segunda && data <= domingo)
    .flatMap(([data, projetos]) =>
      [...projetos].map(([projeto, ms]) => ({ data, projeto, minutos: Math.min(Math.round(ms / 60_000), MINUTOS_DO_DIA) })),
    )
    .filter((r) => r.minutos > 0);
}

/** Os arquivos (em UTC) que podem ter eventos da semana, com a folga. */
function mesesDaSemana(segunda: string): string[] {
  return [somarDias(segunda, -2), somarDias(segunda, 9)].map((dia) => `${dia.slice(0, 7)}.jsonl`);
}

/** Como no `SECOND_BRAIN_PATH`, aceita `~`. */
function expandir(valor: string): string {
  return path.resolve(valor === "~" || valor.startsWith("~/") ? path.join(os.homedir(), valor.slice(1)) : valor);
}

function estadoDo(erro: unknown): EstadoDoRegistro {
  switch ((erro as NodeJS.ErrnoException).code) {
    case "ENOENT":
    case "ENOTDIR":
      return "sem-pasta";
    case "EACCES":
    case "EPERM":
      return "sem-permissao";
    default:
      return "erro";
  }
}

/** Lê o registro das semanas pedidas (pela segunda-feira). `valor` é a JARVIS_ATIVIDADE. */
export async function lerRegistro(valor: string | undefined, segundas: string[], agora: number, fuso: string): Promise<Registro> {
  const vazio = { ilegiveis: 0, tempos: [] };
  if (!valor?.trim()) return { estado: "desligado", ...vazio };
  try {
    const pasta = expandir(valor.trim());
    const existem = new Set(await readdir(pasta));
    const nomes = [...new Set(segundas.flatMap(mesesDaSemana))].filter((n) => existem.has(n)).sort();
    const meses = await Promise.all(nomes.map((n) => lerMes(path.join(pasta, n))));
    const eventos = meses.flatMap((m) => m.eventos);
    return {
      estado: "ligado",
      ilegiveis: meses.reduce((s, m) => s + m.ilegiveis, 0),
      tempos: segundas.flatMap((s) => temposDaSemana(eventos, s, agora, fuso)),
    };
  } catch (erro) {
    return { estado: estadoDo(erro), ...vazio };
  }
}
