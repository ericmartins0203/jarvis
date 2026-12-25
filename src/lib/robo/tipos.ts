// O contrato entre a cena e o que ela desenha. Para trocar o robô por uma
// imagem ou um modelo, basta outra FonteDePontos; a cena não muda.

export type EstadoDoRobo = "calma" | "alerta";

/** A que parte cada ponto pertence: a cena anima e colore por grupo. */
export const GRUPO = { corpo: 0, olhos: 1, antena: 2, contorno: 3 } as const;

export interface NuvemDePontos {
  /** xyz de cada ponto, centrados na origem, com altura perto de 2 e a frente em +z. */
  posicoes: Float32Array;
  /** Um valor de GRUPO por ponto. */
  grupos: Uint8Array;
  /** Opcional: a normal de cada ponto. Com ela, a cena ilumina e esconde o que está de costas. */
  normais?: Float32Array;
}

export type FonteDePontos = (quantidade: number) => NuvemDePontos | Promise<NuvemDePontos>;
