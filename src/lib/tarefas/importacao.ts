// Do tarefas.md para o banco. Cada linha vira uma tarefa com uma chave de
// origem (um hash do conteúdo), para que rodar de novo não duplique nada.

import { createHash } from "node:crypto";
import type { TarefaDoArquivo } from "./parser";
import type { Estado } from "./regras";

export interface ParaImportar {
  origem: string;
  estado: Estado;
  extras: Record<string, string>;
  /** Para o relatório: "L12". */
  linha: number;
  avisos: string[];
}

/** A mesma linha gera sempre a mesma chave; mudar texto, dia, projeto ou status gera outra. */
export function chaveDeOrigem(t: TarefaDoArquivo): string {
  const conteudo = [t.feita ? "x" : " ", t.texto, t.prazo ?? "", t.projeto ?? ""].join("\u241f");
  return `tarefas.md:${createHash("sha256").update(conteudo).digest("hex").slice(0, 16)}`;
}

export function paraImportar(t: TarefaDoArquivo): ParaImportar {
  return {
    origem: chaveDeOrigem(t),
    linha: t.linha,
    avisos: t.avisos,
    extras: t.extras,
    estado: {
      texto: t.texto,
      status: t.feita ? "feita" : "a_fazer",
      prazo: t.prazo,
      hora: t.prazo ? t.hora : undefined,
      estMin: t.estMin && t.estMin > 0 ? t.estMin : undefined,
      prio: t.prio,
      projeto: t.projeto,
      adiada: t.adiada,
      feito: t.feita ? t.feito : undefined,
    },
  };
}
