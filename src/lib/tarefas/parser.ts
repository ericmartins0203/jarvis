// Lê o tarefas.md do second brain. O formato é o da skill `tarefas` do vault:
//
//   - [ ] O que fazer [prazo:: 2026-11-28] [prio:: alta] [projeto:: revista-ubc] [est:: 2h]
//   - [x] O que foi feito [prazo:: 2026-11-25] [feito:: 2026-11-25]
//
// Os campos `[campo:: valor]` são inline fields do Dataview. Só o texto é
// obrigatório. Este módulo só lê: quem escreve no tarefas.md é a skill.

import { ehDataValida } from "./datas";

export type Prioridade = "alta" | "media" | "baixa";

export interface Tarefa {
  /** Estável enquanto a linha não muda de lugar: "L22". */
  id: string;
  /** Linha no arquivo, começando em 1. */
  linha: number;
  texto: string;
  feita: boolean;
  prazo?: string;
  prio: Prioridade;
  projeto?: string;
  /** Estimativa como foi escrita ("2h30"). */
  est?: string;
  /** Estimativa em minutos, quando deu para entender. */
  estMin?: number;
  adiada: number;
  feito?: string;
  /** Campos que o formato não conhece, preservados como vieram. */
  extras: Record<string, string>;
  /** O que não deu para entender na linha. */
  avisos: string[];
}

export interface ArquivoDeTarefas {
  tarefas: Tarefa[];
  /** `atualizado:` do frontmatter, se houver. */
  atualizado?: string;
}

const LINHA_DE_TAREFA = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const CAMPO = /\[([^[\]:]+?)::\s*([^[\]]*?)\s*\]/g;
const WIKILINK = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

const APELIDOS: Record<string, string> = {
  prioridade: "prio",
  estimativa: "est",
};

/** Troca um trecho por quebras de linha, para não mudar a numeração. */
function apagarMantendoLinhas(trecho: string): string {
  return trecho.replace(/[^\n]/g, "");
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/** "15m", "1h", "2h30", "1h30m", "1,5h", "90min" → minutos. */
export function lerEstimativa(valor: string): number | undefined {
  const v = valor.trim().toLowerCase().replace(/\s+/g, "");
  let m = /^(\d+)h(?:(\d+)m?)?$/.exec(v);
  if (m) return Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0);
  m = /^(\d+)(?:m|min)$/.exec(v);
  if (m) return Number(m[1]);
  m = /^(\d+[.,]\d+)h$/.exec(v);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 60);
  return undefined;
}

/** 90 → "1h30", 60 → "1h", 45 → "45m". */
export function formatarMinutos(min: number): string {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto ? `${h}h${String(resto).padStart(2, "0")}` : `${h}h`;
}

function lerFrontmatter(md: string): { corpo: string; dados: Record<string, string> } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(md);
  if (!m) return { corpo: md, dados: {} };
  const dados: Record<string, string> = {};
  for (const linha of m[1].split(/\r?\n/)) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(linha);
    if (kv) dados[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  return { corpo: apagarMantendoLinhas(m[0]) + md.slice(m[0].length), dados };
}

export function lerLinha(conteudo: string, linha: number, feita: boolean): Tarefa {
  const tarefa: Tarefa = {
    id: `L${linha}`,
    linha,
    texto: "",
    feita,
    prio: "media",
    adiada: 0,
    extras: {},
    avisos: [],
  };

  for (const [, chaveBruta, valor] of conteudo.matchAll(CAMPO)) {
    const chave = APELIDOS[semAcento(chaveBruta.trim().toLowerCase())] ??
      semAcento(chaveBruta.trim().toLowerCase());
    switch (chave) {
      case "prazo":
      case "feito":
        if (ehDataValida(valor)) tarefa[chave] = valor;
        else tarefa.avisos.push(`${chave} "${valor}" não é uma data AAAA-MM-DD`);
        break;
      case "prio": {
        const p = semAcento(valor.toLowerCase());
        if (p === "alta" || p === "media" || p === "baixa") tarefa.prio = p;
        else tarefa.avisos.push(`prio "${valor}" não é alta, media ou baixa`);
        break;
      }
      case "projeto":
        if (valor) tarefa.projeto = valor;
        break;
      case "est":
        tarefa.est = valor;
        tarefa.estMin = lerEstimativa(valor);
        if (tarefa.estMin === undefined) {
          tarefa.avisos.push(`est "${valor}" não está no formato 30m, 1h ou 2h30`);
        }
        break;
      case "adiada": {
        const n = Number(valor);
        if (Number.isInteger(n) && n >= 0) tarefa.adiada = n;
        else tarefa.avisos.push(`adiada "${valor}" não é um número`);
        break;
      }
      default:
        tarefa.extras[chaveBruta.trim()] = valor;
    }
  }

  tarefa.texto = conteudo
    .replace(CAMPO, " ")
    .replace(WIKILINK, (_, alvo: string, apelido?: string) => apelido ?? alvo)
    .replace(/\s+/g, " ")
    .trim();

  return tarefa;
}

export function lerTarefas(markdown: string): ArquivoDeTarefas {
  const { corpo, dados } = lerFrontmatter(markdown.replace(/^﻿/, ""));
  // O comentário do topo do arquivo traz uma linha de exemplo que não é tarefa.
  const semComentarios = corpo.replace(/<!--[\s\S]*?-->/g, apagarMantendoLinhas);

  const tarefas: Tarefa[] = [];
  let dentroDeCodigo = false;
  semComentarios.split(/\r?\n/).forEach((texto, i) => {
    if (/^\s*(```|~~~)/.test(texto)) dentroDeCodigo = !dentroDeCodigo;
    if (dentroDeCodigo) return;
    const m = LINHA_DE_TAREFA.exec(texto);
    if (m) tarefas.push(lerLinha(m[2], i + 1, m[1] !== " "));
  });

  return {
    tarefas,
    atualizado: dados.atualizado && ehDataValida(dados.atualizado) ? dados.atualizado : undefined,
  };
}
