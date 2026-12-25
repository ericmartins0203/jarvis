// O contrato entre a cena e o que ela desenha. Outra forma feita por código entra
// como outra FonteDeFigura, sem mexer na cena: ela precisa trazer estes dados por
// vértice. Um modelo pronto (GLB), com texturas e materiais próprios, não cabe
// aqui: pede outro arquivo de cena que devolva a mesma interface `Cena` (cena.ts).

export type EstadoDoRobo = "calma" | "alerta";

/**
 * Uma malha só, com tudo que varia guardado por vértice: assim o robô inteiro
 * sai numa chamada de desenho. A altura fica perto de 2, a frente é +z e o eixo
 * da cabeça passa por x = 0.
 */
export interface Figura {
  posicoes: Float32Array;
  normais: Float32Array;
  indices: Uint32Array;
  /** Quanto cada vértice acompanha o olhar: 0 fica no lugar (ombros), 1 gira junto (cabeça). */
  giro: Float32Array;
  /**
   * Quatro valores por vértice, de 0 a 1:
   * tom (borracha escura a metal claro), aspereza, luz própria e oclusão (0 = no fundo de um vão).
   */
  acabamento: Float32Array;
  /**
   * Três valores por vértice, só do vidro do visor: x e y no visor, de -1 a 1, e
   * 1 no terceiro. No resto, zeros. A linha de luz é desenhada nestas coordenadas.
   */
  visor: Float32Array;
  /** O ponto em torno do qual a cabeça gira. */
  eixo: [number, number, number];
  /** Brilhos suaves, sempre virados para a câmera. */
  halos: { centro: [number, number, number]; raio: number; giro: number }[];
}

/** `detalhe` vai de 0 a 1: quanto menor, menos triângulos. */
export type FonteDeFigura = (detalhe: number) => Figura | Promise<Figura>;
