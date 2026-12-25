// Horas na memória do servidor: a demo, e os testes das regras. As mesmas
// recusas do banco. Tudo some quando o servidor reinicia.

import { randomUUID } from "node:crypto";
import { editada, jaConfirmado, jaLancado, mudouDeLugar } from "./regras";
import {
  conferirRepetido,
  conferirVersao,
  CronometroCorrendo,
  CronometroMudou,
  HoraNaoEncontrada,
  JaConfirmada,
  LancamentoMudou,
  type Agora,
  type RepositorioDeHoras,
} from "./repositorio";
import type { Cronometro, DadosHora, Decisao, Hora, Origem } from "./tipos";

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
    if (decisoes.some((d) => jaLancado(horas, this.correndo, d, agora.ms, agora.fuso) !== d.jaLancado)) throw new LancamentoMudou();
    let gravadas = 0;
    for (const d of decisoes) {
      if (this.todas().some((h) => h.origem === "sugestao" && h.data === d.data && h.projeto === d.projeto)) continue;
      this.por(randomUUID(), { data: d.data, projeto: d.projeto, minutos: d.gravar }, "sugestao");
      gravadas++;
    }
    return gravadas;
  }

  private conferirConfirmada(d: DadosHora, ciente: number) {
    const confirmado = jaConfirmado(this.todas(), d);
    if (confirmado !== ciente && confirmado > 0) throw new JaConfirmada(confirmado);
  }

  async criar(id: string, dados: DadosHora, ciente: number): Promise<void> {
    const existente = this.horas.get(id);
    if (existente) return conferirRepetido(existente, dados);
    this.conferirConfirmada(dados, ciente);
    this.por(id, dados, "manual");
  }

  private ler(id: string, versao: string): Hora {
    const h = this.horas.get(id);
    if (!h) throw new HoraNaoEncontrada();
    conferirVersao(h, versao);
    return h;
  }

  async editar(id: string, dados: DadosHora, versao: string, ciente: number): Promise<void> {
    const antes = this.ler(id, versao);
    const depois = editada(antes, dados);
    if (mudouDeLugar(antes, depois)) this.conferirConfirmada(depois, ciente);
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
    this.correndo = null;
    for (const l of linhas) this.por(randomUUID(), l, "timer");
  }
}
