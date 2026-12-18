// Onde as tarefas moram. A tela fala com esta interface; por trás, o banco
// (o normal) ou a memória (a demo). Na Etapa 2, o servidor MCP usa a mesma.

import type { DadosTarefa, Tarefa } from "./tipos";

export interface Repositorio {
  /** Abertas, mais as concluídas dos últimos 90 dias. */
  listar(hoje: string): Promise<Tarefa[]>;
  criar(dados: DadosTarefa, hoje: string): Promise<Tarefa>;
  editar(id: string, dados: DadosTarefa, hoje: string): Promise<Tarefa>;
  concluir(id: string, hoje: string): Promise<Tarefa>;
  reabrir(id: string, hoje: string): Promise<Tarefa>;
  /** Muda só o dia e o horário. */
  mover(id: string, prazo: string | undefined, hora: string | undefined, hoje: string): Promise<Tarefa>;
  apagar(id: string): Promise<void>;
}

export class TarefaNaoEncontrada extends Error {
  constructor(id: string) {
    super(`Tarefa ${id} não encontrada.`);
    this.name = "TarefaNaoEncontrada";
  }
}

/** Quantos dias de concluídas a tela carrega. */
export const DIAS_DE_CONCLUIDAS = 90;
