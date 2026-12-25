// Onde as horas moram: o banco (o normal) ou a memória (a demo).

import { jaConfirmado, jaLancado, lugar, MINUTOS_DO_DIA } from "./regras";
import type { Ciencia, Cronometro, DadosHora, Decisao, Hora } from "./tipos";

/** O relógio de quem pede, para o cronômetro que ainda corre entrar na conta. */
export interface Agora {
  ms: number;
  fuso: string;
}

/**
 * Nenhum dia passa de 24 h no total: quem aumentaria além disso sai com
 * DiaCheio, e nada muda.
 */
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
   * Se somar em dobro com uma sugestão confirmada, sai SomaEmDobro, a não ser
   * que `ciente` diga exatamente isso.
   */
  criar(id: string, dados: DadosHora, ciente: Ciencia | null): Promise<void>;
  /** Vale o mesmo ao mudar de dia ou projeto e ao reabrir uma sugestão descartada. */
  editar(id: string, dados: DadosHora, versao: string, ciente: Ciencia | null, agora: Agora): Promise<void>;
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
export class SomaEmDobro extends Recusa {
  constructor(
    /** O que já está lá, e o que a pessoa precisa aceitar para somar. */
    readonly ja: Ciencia,
    readonly origem: "sugestao" | "lancamento",
  ) {
    super("Já há tempo de outra fonte nesse dia e projeto.");
  }
}
export class DiaCheio extends Recusa {
  constructor(readonly data: string, readonly total: number) {
    super("O dia passaria de 24 h.");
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

/**
 * O mesmo trabalho pode chegar por duas fontes: o registro e a mão. Gravar em cima
 * da outra exige que a pessoa tenha visto quanto já está lá, nesse dia e projeto.
 */
function exigirCiencia(minutos: number, origem: SomaEmDobro["origem"], { data, projeto }: DadosHora, ciente: Ciencia | null): void {
  if (minutos === 0 || (ciente?.minutos === minutos && lugar(ciente) === lugar({ data, projeto }))) return;
  throw new SomaEmDobro({ data, projeto, minutos }, origem);
}

export function conferirNova(horas: Hora[], dados: DadosHora, ciente: Ciencia | null): void {
  exigirCiencia(jaConfirmado(horas, dados), "sugestao", dados, ciente);
}

/** Só pergunta quando a edição passa a contar onde não contava: ao mudar de lugar e ao reabrir uma sugestão descartada. */
export function conferirEdicao(horas: Hora[], c: Cronometro | null, antes: Hora, depois: DadosHora, ciente: Ciencia | null, agora: Agora): void {
  if (antes.origem !== "sugestao") {
    if (lugar(antes) !== lugar(depois)) conferirNova(horas, depois, ciente);
  } else if (antes.minutos === 0 && depois.minutos > 0) {
    exigirCiencia(jaLancado(horas, c, depois, agora.ms, agora.fuso), "lancamento", depois, ciente);
  }
}

/** Um dia tem 24 h, somando todos os projetos. Diminuir é sempre permitido. */
export function conferirLimite(horas: Hora[], novas: DadosHora[], antes?: Hora): void {
  for (const data of new Set(novas.map((n) => n.data))) {
    const soma = (lista: DadosHora[]) => lista.filter((h) => h.data === data).reduce((s, h) => s + h.minutos, 0);
    const total = soma(horas) - (antes ? soma([antes]) : 0) + soma(novas);
    if (total > MINUTOS_DO_DIA && total > soma(horas)) throw new DiaCheio(data, total);
  }
}

/** As sugestões que ainda não têm decisão, nem com o nome escrito de outro jeito. */
export function semDecisao(horas: Hora[], decisoes: Decisao[]): Decisao[] {
  const decididas = new Set(horas.filter((h) => h.origem === "sugestao").map(lugar));
  return decisoes.filter((d) => !decididas.has(lugar(d)));
}

export function conferirVersao(atual: Hora, versao: string): void {
  if (atual.versao !== versao) throw new HoraMudou();
}

/** O mesmo pedido chegou duas vezes (dois cliques, ou a resposta se perdeu): tudo certo. Com outro conteúdo, não. */
export function conferirRepetido(gravada: Hora, dados: DadosHora): void {
  const igual = (["data", "projeto", "minutos", "nota"] as const).every((c) => gravada[c] === dados[c]);
  if (!igual) throw new HoraMudou();
}
