// Onde as horas moram: o banco (o normal) ou a memória (a demo).

import type { Cronometro, DadosHora, Decisao, Hora } from "./tipos";

/** O relógio de quem pede, para o cronômetro que ainda corre entrar na conta. */
export interface Agora {
  ms: number;
  fuso: string;
}

export interface RepositorioDeHoras {
  /** De `de` até `ate`, inclusivos. Traz também as descartadas (minutos 0). */
  listar(de: string, ate: string): Promise<Hora[]>;
  /** Os projetos que já têm horas. */
  projetos(): Promise<string[]>;
  /**
   * Grava as decisões, todas ou nenhuma. Se o tempo já lançado num desses dias
   * mudou, sai LancamentoMudou. Devolve quantas gravou: as que outra aba já
   * tinha decidido ficam como estavam.
   */
  decidir(decisoes: Decisao[], agora: Agora): Promise<number>;
  /**
   * Lançamento manual. O `id` vem de quem pede: repetir o pedido não duplica.
   * `ciente` são os minutos de sugestão confirmada que a tela já mostrou para
   * esse dia e projeto; se não baterem, sai JaConfirmada.
   */
  criar(id: string, dados: DadosHora, ciente: number): Promise<void>;
  editar(id: string, dados: DadosHora, versao: string, ciente: number): Promise<void>;
  /** Apagar uma sugestão decidida a faz esperar de novo. */
  apagar(id: string, versao: string): Promise<void>;

  cronometro(): Promise<Cronometro | null>;
  /** Um por vez: se já houver, sai CronometroCorrendo. */
  comecar(projeto: string, inicio: Date): Promise<void>;
  /** Tira o cronômetro que começou em `inicio` e grava as linhas, tudo junto. Se não é mais ele, CronometroMudou. */
  parar(inicio: string, linhas: DadosHora[]): Promise<void>;
}

class Recusa extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = new.target.name;
  }
}

export class HoraNaoEncontrada extends Recusa {
  constructor() {
    super("Lançamento não encontrado.");
  }
}
export class HoraMudou extends Recusa {
  constructor() {
    super("O lançamento mudou depois de lido.");
  }
}
export class LancamentoMudou extends Recusa {
  constructor() {
    super("O tempo já lançado nesse dia e projeto mudou.");
  }
}
export class JaConfirmada extends Recusa {
  constructor(readonly minutos: number) {
    super("Já há uma sugestão confirmada nesse dia e projeto.");
  }
}
export class CronometroCorrendo extends Recusa {
  constructor() {
    super("Já há um cronômetro correndo.");
  }
}
export class CronometroMudou extends Recusa {
  constructor() {
    super("Esse cronômetro já foi parado.");
  }
}

export function conferirVersao(atual: Hora, versao: string): void {
  if (atual.versao !== versao) throw new HoraMudou();
}

/** O mesmo pedido chegou duas vezes (dois cliques, ou a resposta se perdeu): tudo certo. Com outro conteúdo, não. */
export function conferirRepetido(gravada: Hora, dados: DadosHora): void {
  const igual = (["data", "projeto", "minutos", "nota"] as const).every((c) => gravada[c] === dados[c]);
  if (!igual) throw new HoraMudou();
}
