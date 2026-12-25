// Onde as tarefas moram. A tela fala com esta interface; por trás, o banco
// (o normal) ou a memória (a demo). O servidor MCP usa a mesma.

import type { Alteracao, DadosTarefa, Tarefa } from "./tipos";

/**
 * `versao` é a da tarefa que quem pede leu. Se ela mudou desde então, nada é
 * gravado e sai TarefaMudou. Sem `versao`, vale a última gravação.
 */
export interface Repositorio {
  /** Abertas, mais as concluídas dos últimos 90 dias. */
  listar(hoje: string): Promise<Tarefa[]>;
  criar(dados: DadosTarefa, hoje: string): Promise<Tarefa>;
  editar(id: string, dados: DadosTarefa, hoje: string, versao?: string): Promise<Tarefa>;
  /** Muda só os campos informados. Pode dar AlteracaoInvalida. */
  alterar(id: string, alteracao: Alteracao, hoje: string, versao?: string): Promise<Tarefa>;
  concluir(id: string, hoje: string, versao?: string): Promise<Tarefa>;
  reabrir(id: string, hoje: string, versao?: string): Promise<Tarefa>;
  /** Muda só o dia e o horário. `hora` ausente mantém a que está gravada; null tira. */
  mover(id: string, prazo: string | undefined, hora: string | null | undefined, hoje: string, versao?: string): Promise<Tarefa>;
  apagar(id: string, versao?: string): Promise<void>;
}

export class TarefaNaoEncontrada extends Error {
  constructor(id: string) {
    super(`Tarefa ${id} não encontrada.`);
    this.name = "TarefaNaoEncontrada";
  }
}

/** A tarefa mudou depois de lida. Leva o estado atual. */
export class TarefaMudou extends Error {
  constructor(readonly atual: Tarefa) {
    super(`Tarefa ${atual.id} mudou depois de lida.`);
    this.name = "TarefaMudou";
  }
}

export function conferirVersao(atual: Tarefa, versao: string | undefined): void {
  if (versao !== undefined && versao !== atual.versao) throw new TarefaMudou(atual);
}

/** Quantos dias de concluídas a tela carrega. */
export const DIAS_DE_CONCLUIDAS = 90;
