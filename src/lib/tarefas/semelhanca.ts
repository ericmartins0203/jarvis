// Tarefas parecidas, para o MCP não criar a mesma duas vezes.

import type { Tarefa } from "./tipos";

const MINIMO = 0.6;

/** Sem acento, maiúscula nem pontuação, com um espaço entre as palavras. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Mesmo texto normalizado, ou 60% das palavras em comum (Jaccard). */
export function parecidos(a: string, b: string): boolean {
  const na = normalizar(a);
  const nb = normalizar(b);
  // Só símbolos: não há palavras para comparar.
  if (!na || !nb) return a.trim() === b.trim();
  if (na === nb) return true;
  const pa = new Set(na.split(" "));
  const pb = new Set(nb.split(" "));
  const comuns = [...pa].filter((p) => pb.has(p)).length;
  return comuns / (pa.size + pb.size - comuns) >= MINIMO;
}

/** As abertas parecidas com `texto`. As concluídas não contam: tarefa que se repete é normal. */
export function parecidas(texto: string, tarefas: Tarefa[]): Tarefa[] {
  return tarefas.filter((t) => !t.feita && parecidos(texto, t.texto));
}
