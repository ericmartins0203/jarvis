// O que as telas sabem da agenda, venha do Google ou da demo. Só leitura:
// nada aqui volta para o Google.

export interface Evento {
  id: string;
  titulo: string;
  diaInteiro: boolean;
  /** Marcado como "Livre" no Google: aparece, mas não conta como ocupado. */
  livre: boolean;
  /** Primeiro e último dia, AAAA-MM-DD, no fuso do JARVIS. O fim é inclusivo. */
  inicio: string;
  fim: string;
  /** HH:MM, só quando não é de dia inteiro. */
  horaInicio?: string;
  horaFim?: string;
}

export interface Feriado {
  data: string;
  nome: string;
}

export type EstadoAgenda = "demo" | "conectada" | "desconectada" | "expirada" | "nao-configurada" | "indisponivel";

export interface RespostaAgenda {
  estado: EstadoAgenda;
  eventos: Evento[];
  feriados: Feriado[];
  /** Quando o Google respondeu pela última vez (ISO). */
  atualizadoEm?: string;
  /** O Google falhou agora e estes são os últimos dados que ele deu. */
  desatualizada: boolean;
  /** Eventos demais para ler tudo. */
  incompleta: boolean;
}

/** Dias inclusivos, no máximo MAX_DIAS. */
export interface Intervalo {
  de: string;
  ate: string;
}

export const MAX_DIAS = 62;
