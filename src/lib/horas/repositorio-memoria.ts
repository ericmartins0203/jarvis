// Horas na memória do servidor: a demo, e os testes das regras. As mesmas
// recusas do banco. Tudo some quando o servidor reinicia.

import { randomUUID } from "node:crypto";
import { editada, jaLancado } from "./regras";
import {
  conferirEdicao,
  conferirLimite,
  conferirNova,
  conferirRepetido,
  conferirVersao,
  CronometroCorrendo,
  CronometroMudou,
  HoraNaoEncontrada,
  LancamentoMudou,
  semDecisao,
  type Agora,
  type RepositorioDeHoras,
} from "./repositorio";
import type { Ciencia, Cronometro, DadosHora, Decisao, Hora, Origem } from "./tipos";

export class HorasEmMemoria implements RepositorioDeHoras {
  private horas = new Map<string, Hora>();
  private correndo: Cronometro | null = null;
  private gravacoes = 0;

  constructor(iniciais: (DadosHora & { origem: Origem })[] = []) {
    for (const h of iniciais) this.por(randomUUID(), h, h.origem);
  }

  private por(id: string, d: DadosHora, origem: Origem) {
    const { data, projeto, minutos, nota } = d;
    this.horas.set(id, { id, data, projeto, minutos, nota, origem, versao: `v${++this.gravacoes}` });
  }

  private todas(): Hora[] {
    return [...this.horas.values()];
  }

  async listar(de: string, ate: string): Promise<Hora[]> {
    return this.todas()
      .filter((h) => h.data >= de && h.data <= ate)
      .sort((a, b) => a.data.localeCompare(b.data))
      .map((h) => ({ ...h }));
  }

  async projetos(): Promise<string[]> {
    return [...new Set(this.todas().map((h) => h.projeto))].sort((a, b) => a.localeCompare(b));
  }

  async decidir(decisoes: Decisao[], agora: Agora): Promise<number> {
    const horas = this.todas();
    const novas = semDecisao(horas, decisoes);
    if (novas.some((d) => jaLancado(horas, this.correndo, d, agora.ms, agora.fuso) !== d.jaLancado)) throw new LancamentoMudou();
    const linhas = novas.map((d) => ({ data: d.data, projeto: d.projeto, minutos: d.gravar }));
    conferirLimite(horas, linhas);
    for (const l of linhas) this.por(randomUUID(), l, "sugestao");
    return linhas.length;
  }

  async criar(id: string, dados: DadosHora, ciente: Ciencia | null): Promise<void> {
    const existente = this.horas.get(id);
    if (existente) return conferirRepetido(existente, dados);
    conferirNova(this.todas(), dados, ciente);
    conferirLimite(this.todas(), [dados]);
    this.por(id, dados, "manual");
  }

  private ler(id: string, versao: string): Hora {
    const h = this.horas.get(id);
    if (!h) throw new HoraNaoEncontrada();
    conferirVersao(h, versao);
    return h;
  }

  async editar(id: string, dados: DadosHora, versao: string, ciente: Ciencia | null, agora: Agora): Promise<void> {
    const antes = this.ler(id, versao);
    const depois = editada(antes, dados);
    conferirEdicao(this.todas(), this.correndo, antes, depois, ciente, agora);
    conferirLimite(this.todas(), [depois], antes);
    this.por(id, depois, antes.origem);
  }

  async apagar(id: string, versao: string): Promise<void> {
    this.ler(id, versao);
    this.horas.delete(id);
  }

  async cronometro(): Promise<Cronometro | null> {
    return this.correndo && { ...this.correndo };
  }

  async comecar(projeto: string, inicio: Date): Promise<void> {
    if (this.correndo) throw new CronometroCorrendo();
    this.correndo = { projeto, inicio: inicio.toISOString() };
  }

  async parar(inicio: string, linhas: DadosHora[]): Promise<void> {
    if (this.correndo?.inicio !== inicio) throw new CronometroMudou();
    conferirLimite(this.todas(), linhas);
    this.correndo = null;
    for (const l of linhas) this.por(randomUUID(), l, "timer");
  }
}
