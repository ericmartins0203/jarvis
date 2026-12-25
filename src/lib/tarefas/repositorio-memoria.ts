// Tarefas na memória do servidor: a demo, e os testes das regras. Tudo some
// quando o servidor reinicia.

import { randomUUID } from "node:crypto";
import { diasEntre } from "./datas";
import { alterada, aplicar, concluida, movida, paraTarefa, reaberta, type Estado } from "./regras";
import { conferirVersao, DIAS_DE_CONCLUIDAS, TarefaNaoEncontrada, type Repositorio } from "./repositorio";
import type { Alteracao, DadosTarefa, Tarefa } from "./tipos";

export class RepositorioEmMemoria implements Repositorio {
  private tarefas = new Map<string, Tarefa>();
  private contador = 0;
  private gravacoes = 0;

  constructor(iniciais: Tarefa[] = []) {
    for (const t of iniciais) {
      this.tarefas.set(t.id, { ...t, versao: this.novaVersao() });
      this.contador = Math.max(this.contador, t.ordem);
    }
  }

  private novaVersao(): string {
    return `v${++this.gravacoes}`;
  }

  async listar(hoje: string): Promise<Tarefa[]> {
    return [...this.tarefas.values()]
      .filter((t) => !t.feita || !t.feito || diasEntre(t.feito, hoje) <= DIAS_DE_CONCLUIDAS)
      .map((t) => ({ ...t }));
  }

  async criar(dados: DadosTarefa, hoje: string): Promise<Tarefa> {
    const t = { ...paraTarefa(randomUUID(), ++this.contador, aplicar(undefined, dados, hoje)), versao: this.novaVersao() };
    this.tarefas.set(t.id, t);
    return { ...t };
  }

  private gravar(id: string, versao: string | undefined, calcular: (antes: Tarefa) => Estado): Tarefa {
    const antes = this.tarefas.get(id);
    if (!antes) throw new TarefaNaoEncontrada(id);
    conferirVersao(antes, versao);
    const depois = { ...paraTarefa(id, antes.ordem, calcular(antes), antes.extras), versao: this.novaVersao() };
    this.tarefas.set(id, depois);
    return { ...depois };
  }

  async editar(id: string, dados: DadosTarefa, hoje: string, versao?: string) {
    return this.gravar(id, versao, (antes) => aplicar(antes, dados, hoje));
  }

  async alterar(id: string, alteracao: Alteracao, hoje: string, versao?: string) {
    return this.gravar(id, versao, (antes) => alterada(antes, alteracao, hoje));
  }

  async concluir(id: string, hoje: string, versao?: string) {
    return this.gravar(id, versao, (antes) => concluida(antes, hoje));
  }

  async reabrir(id: string, hoje: string, versao?: string) {
    return this.gravar(id, versao, (antes) => reaberta(antes, hoje));
  }

  async mover(id: string, prazo: string | undefined, hora: string | null | undefined, hoje: string, versao?: string) {
    return this.gravar(id, versao, (antes) => movida(antes, prazo, hora, hoje));
  }

  async apagar(id: string, versao?: string): Promise<void> {
    const atual = this.tarefas.get(id);
    if (!atual) throw new TarefaNaoEncontrada(id);
    conferirVersao(atual, versao);
    this.tarefas.delete(id);
  }
}
