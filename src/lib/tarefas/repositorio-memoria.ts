// Tarefas na memória do servidor: a demo, e os testes das regras. Tudo some
// quando o servidor reinicia.

import { randomUUID } from "node:crypto";
import { diasEntre } from "./datas";
import { aplicar, concluida, movida, paraTarefa, reaberta, type Estado } from "./regras";
import { DIAS_DE_CONCLUIDAS, TarefaNaoEncontrada, type Repositorio } from "./repositorio";
import type { DadosTarefa, Tarefa } from "./tipos";

export class RepositorioEmMemoria implements Repositorio {
  private tarefas = new Map<string, Tarefa>();
  private contador = 0;

  constructor(iniciais: Tarefa[] = []) {
    for (const t of iniciais) {
      this.tarefas.set(t.id, { ...t });
      this.contador = Math.max(this.contador, t.ordem);
    }
  }

  async listar(hoje: string): Promise<Tarefa[]> {
    return [...this.tarefas.values()]
      .filter((t) => !t.feita || !t.feito || diasEntre(t.feito, hoje) <= DIAS_DE_CONCLUIDAS)
      .map((t) => ({ ...t }));
  }

  async criar(dados: DadosTarefa, hoje: string): Promise<Tarefa> {
    const t = paraTarefa(randomUUID(), ++this.contador, aplicar(undefined, dados, hoje));
    this.tarefas.set(t.id, t);
    return { ...t };
  }

  private gravar(id: string, calcular: (antes: Tarefa) => Estado): Tarefa {
    const antes = this.tarefas.get(id);
    if (!antes) throw new TarefaNaoEncontrada(id);
    const depois = paraTarefa(id, antes.ordem, calcular(antes), antes.extras);
    this.tarefas.set(id, depois);
    return { ...depois };
  }

  async editar(id: string, dados: DadosTarefa, hoje: string) {
    return this.gravar(id, (antes) => aplicar(antes, dados, hoje));
  }

  async concluir(id: string, hoje: string) {
    return this.gravar(id, (antes) => concluida(antes, hoje));
  }

  async reabrir(id: string, hoje: string) {
    return this.gravar(id, (antes) => reaberta(antes, hoje));
  }

  async mover(id: string, prazo: string | undefined, hora: string | undefined, hoje: string) {
    return this.gravar(id, (antes) => movida(antes, prazo, hora, hoje));
  }

  async apagar(id: string): Promise<void> {
    if (!this.tarefas.delete(id)) throw new TarefaNaoEncontrada(id);
  }
}
