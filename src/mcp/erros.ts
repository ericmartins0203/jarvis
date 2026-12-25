// O que uma ferramenta responde quando algo dá errado. O que o Claude precisa
// corrigir vai em ErroDeUso; o resto sai com texto fixo e uma referência, que
// também está no log. A mensagem do banco nunca aparece em nenhum dos dois.

import { randomUUID } from "node:crypto";
import { AlteracaoInvalida, type Erros } from "@/lib/tarefas/regras";
import { TarefaMudou, TarefaNaoEncontrada } from "@/lib/tarefas/repositorio";
import type { Tarefa } from "@/lib/tarefas/tipos";

/** Um pedido recusado, com um texto nosso. */
export class ErroDeUso extends Error {}

export function errosDeCampo(erros: Erros): ErroDeUso {
  const lista = Object.entries(erros).map(([campo, texto]) => `${campo}: ${texto}`);
  return new ErroDeUso(`Nada foi gravado. ${lista.join(" ")}`);
}

export interface Falha {
  mensagem: string;
  /** Para o log: o tipo da recusa ou o código da falha. */
  motivo: string;
  referencia?: string;
  /** Quando a versão não bate, como a tarefa está agora. */
  atual?: Tarefa;
}

export function explicar(erro: unknown): Falha {
  if (erro instanceof AlteracaoInvalida) return explicar(errosDeCampo(erro.erros));
  if (erro instanceof ErroDeUso) return { mensagem: erro.message, motivo: "recusada" };
  if (erro instanceof TarefaNaoEncontrada) {
    return { mensagem: "Essa tarefa não existe. Nada foi gravado. Use listar_tarefas para achar o id.", motivo: "nao-encontrada" };
  }
  if (erro instanceof TarefaMudou) {
    return {
      mensagem:
        "A versão não é a atual desta tarefa. Nada foi gravado. Veja em `atual` como ela está; se o pedido ainda fizer sentido, tente com a versão nova.",
      motivo: "versao-velha",
      atual: erro.atual,
    };
  }
  const referencia = randomUUID().slice(0, 8);
  return {
    mensagem: `O JARVIS não conseguiu falar com o banco ou concluir o pedido. Confira com listar_tarefas antes de repetir uma gravação. Referência: ${referencia}.`,
    motivo: codigo(erro),
    referencia,
  };
}

/** Só um código conhecido (P2002, ECONNREFUSED, 42501), nunca o texto. */
function codigo(erro: unknown): string {
  const e = erro as { code?: unknown; cause?: { code?: unknown; originalCode?: unknown } } | null;
  const achado = [e?.cause?.originalCode, e?.cause?.code, e?.code].find((c) => typeof c === "string" && /^[A-Z0-9_]{4,30}$/.test(c));
  return (achado as string | undefined) ?? "desconhecido";
}
