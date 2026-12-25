// O formato das horas que as telas usam, venham do banco ou da demo.

/** De onde a linha veio: do registro de atividade, do cronômetro ou digitada. */
export type Origem = "sugestao" | "timer" | "manual";

export interface DadosHora {
  /** AAAA-MM-DD. */
  data: string;
  projeto: string;
  minutos: number;
  nota?: string;
}

export interface Hora extends DadosHora {
  id: string;
  origem: Origem;
  /** Muda a cada gravação; serve para não sobrescrever o que mudou no meio. */
  versao: string;
}

export interface Cronometro {
  projeto: string;
  /** Instante do começo (ISO). Também identifica o cronômetro: parar exige o mesmo. */
  inicio: string;
}

/** O que o registro de atividade diz de um dia e projeto. */
export interface Registrado {
  data: string;
  projeto: string;
  minutos: number;
}

/**
 * O tempo que a pessoa viu que somaria em dobro e aceitou somar. Só vale para
 * este dia, projeto e tempo: se um deles muda, avisa de novo.
 */
export type Ciencia = Registrado;

/** Um dia encerrado do registro, esperando a decisão do Eric. */
export interface Sugestao extends Registrado {
  /** Minutos do cronômetro ou digitados no mesmo dia e projeto: confirmar somaria em dobro. */
  jaLancado: number;
}

/** A decisão sobre uma sugestão, com o que a tela mostrava. */
export interface Decisao extends Sugestao {
  /** O que gravar. 0 descarta. */
  gravar: number;
}

/**
 * - `desligado`: ninguém disse onde fica a pasta;
 * - `sem-pasta`: disseram, mas ela não existe;
 * - `sem-permissao`: existe, mas este usuário não pode ler.
 */
export type EstadoDoRegistro = "ligado" | "desligado" | "sem-pasta" | "sem-permissao" | "erro";
