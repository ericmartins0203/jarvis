// Os tipos de calculo.mjs, para o app em TypeScript.

export interface EventoDeAtividade {
  /** Milissegundos desde 1970. */
  instante: number;
  evento: string;
  sessao: string;
  projeto: string;
}

export declare const TETO: number;
export declare const DIA: number;
export declare const FUSO: string;
export declare function noFuso(instante: number, fuso?: string): { dia: string; ateMeiaNoite: number };
export declare function dividirPorDia(inicio: number, fim: number, fuso?: string): { dia: string; ms: number }[];
export declare function lerEventos(texto: string): { eventos: EventoDeAtividade[]; ilegiveis: number };
export declare function calcularTempos(
  eventos: EventoDeAtividade[],
  opcoes?: { fuso?: string; agora?: number },
): Map<string, Map<string, number>>;
