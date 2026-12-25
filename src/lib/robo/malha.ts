// Ferramentas para modelar por código: grades, placas chanfradas, peças de
// torno e tubos. Puro, sem three: a saída é uma Figura.

import type { Figura } from "./tipos";

export type V3 = [number, number, number];

export interface Acabamento {
  tom: number;
  aspereza: number;
  luz?: number;
}

export const soma = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const escalar = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
export const mistura = (a: number, b: number, t: number) => a + (b - a) * t;
export const limitar = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const suave = (a: number, b: number, v: number) => {
  const t = limitar((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Curva suave (Catmull-Rom) por uma lista de amostras igualmente espaçadas; t de 0 a 1. */
export function curva(amostras: number[][], t: number): number[] {
  const n = amostras.length - 1;
  const x = limitar(t) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const em = (k: number) => amostras[limitar(k, 0, n)];
  const [a, b, c, d] = [em(i - 1), em(i), em(i + 1), em(i + 2)];
  return b.map((_, k) => {
    const [p, q, r, s] = [a[k], b[k], c[k], d[k]];
    return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)));
  });
}

/** Uma superfície lisa em (s, t), e para que lado fica o lado de fora. */
export interface Superficie {
  ponto: (s: number, t: number) => V3;
  centro: V3;
}

function normalDe(sup: Superficie, s: number, t: number): V3 {
  const e = 1e-3;
  const p = sup.ponto(s, t);
  const n = unit(
    vetorial(menos(sup.ponto(s + e, t), sup.ponto(s - e, t)), menos(sup.ponto(s, t + e), sup.ponto(s, t - e))),
  );
  return escalar(n, menos(p, sup.centro)) < 0 ? [-n[0], -n[1], -n[2]] : n;
}

interface OpcoesDaGrade {
  /** Emenda a última coluna na primeira. */
  fechada?: boolean;
  /** Um ponto do lado de dentro, para as faces ficarem viradas para fora. */
  centro?: V3;
  oclusao?: (u: number, v: number) => number;
  visor?: (p: V3) => [number, number];
}

export class Modelador {
  private pos: number[] = [];
  private nor: number[] = [];
  private idx: number[] = [];
  private acab: number[] = [];
  private vis: number[] = [];

  /** `n` divisões no detalhe máximo; menos no celular. */
  constructor(private detalhe: number) {}
  div(n: number, minimo = 1) {
    return Math.max(minimo, Math.round(n * this.detalhe));
  }

  /** Uma grade de (us × vs) pontos, com normais suaves pesadas pela área: chanfro fino, face lisa. */
  grade(us: number[], vs: number[], f: (u: number, v: number, i: number, j: number) => V3, ac: Acabamento, o: OpcoesDaGrade = {}) {
    const base = this.pos.length / 3;
    const nu = us.length;
    const nv = vs.length;
    const pontos: V3[] = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pontos.push(f(us[i], vs[j], i, j));
    const normais: V3[] = pontos.map(() => [0, 0, 0]);
    const faces: [number, number, number][] = [];
    let virada = 0;
    const colunas = o.fechada ? nu : nu - 1;
    for (let j = 0; j < nv - 1; j++) {
      for (let i = 0; i < colunas; i++) {
        const a = j * nu + i;
        const b = j * nu + ((i + 1) % nu);
        for (const t of [[a, b, b + nu], [a, b + nu, a + nu]] as [number, number, number][]) {
          const n = vetorial(menos(pontos[t[1]], pontos[t[0]]), menos(pontos[t[2]], pontos[t[0]]));
          if (Math.hypot(...n) < 1e-10) continue;
          faces.push(t);
          if (o.centro) virada += escalar(n, menos(pontos[t[0]], o.centro));
          for (const k of t) normais[k] = soma(normais[k], n);
        }
      }
    }
    const lado = virada < 0 ? -1 : 1;
    // Num polo (ou numa emenda) vários vértices caem no mesmo lugar: somam a mesma normal.
    const juntos = new Map<string, V3>();
    const chave = (p: V3) => p.map((v) => Math.round(v * 1e5)).join();
    pontos.forEach((p, k) => juntos.set(chave(p), soma(juntos.get(chave(p)) ?? [0, 0, 0], normais[k])));
    pontos.forEach((p, k) => {
      const n = unit(juntos.get(chave(p))!);
      this.pos.push(...p);
      this.nor.push(n[0] * lado, n[1] * lado, n[2] * lado);
      const oc = o.oclusao?.(us[k % nu], vs[Math.floor(k / nu)]) ?? 1;
      this.acab.push(ac.tom, ac.aspereza, ac.luz ?? 0, oc);
      this.vis.push(...(o.visor ? [...o.visor(p), 1] : [0, 0, 0]));
    });
    for (const [a, b, c] of faces) this.idx.push(base + a, base + (lado > 0 ? b : c), base + (lado > 0 ? c : b));
  }

  /**
   * Uma placa por cima de uma superfície: sobe `altura`, com a borda chanfrada e
   * uma saia que desce até o vão. O vão escurece sozinho, pela oclusão.
   */
  placa(sup: Superficie, o: { altura: number; chanfro?: number; fundo?: number; div: [number, number]; ac: Acabamento; relevo?: (s: number, t: number) => number }) {
    const { altura, chanfro = 0.008, fundo = 0.02 } = o;
    const medir = (g: (k: number) => V3) => {
      let total = 0;
      for (let k = 0; k < 8; k++) total += Math.hypot(...menos(g((k + 1) / 8), g(k / 8)));
      return total;
    };
    const cs = Math.min(0.3, chanfro / medir((k) => sup.ponto(k, 0.5)));
    const ct = Math.min(0.3, chanfro / medir((k) => sup.ponto(0.5, k)));
    const eixo = (c: number, n: number) => {
      const meio = Array.from({ length: n + 1 }, (_, k) => mistura(c, 1 - c, k / n));
      return { em: [0, 0, ...meio, 1, 1], alt: [-fundo, altura - chanfro, ...meio.map(() => altura), altura - chanfro, -fundo] };
    };
    const s = eixo(cs, this.div(o.div[0]));
    const t = eixo(ct, this.div(o.div[1]));
    const oclusoes: number[] = [];
    const n = s.em.length;
    const indices = (lista: number[]) => lista.map((_, k) => k);
    this.grade(
      indices(s.em),
      indices(t.em),
      (_u, _v, i, j) => {
        const h = Math.min(s.alt[i], t.alt[j]);
        oclusoes[j * n + i] = h < 0 ? 0 : h < altura ? 0.75 : 1;
        const dentro = h === altura ? (o.relevo?.(s.em[i], t.em[j]) ?? 0) : 0;
        return soma(sup.ponto(s.em[i], t.em[j]), normalDe(sup, s.em[i], t.em[j]), h + dentro);
      },
      o.ac,
      { centro: sup.centro, oclusao: (i, j) => oclusoes[j * n + i] },
    );
  }

  /** Peça de torno: um perfil (raio, avanço) girado em volta de um eixo. */
  torno(perfil: [number, number][], lados: number, base: { origem: V3; eixo: V3 }, ac: Acabamento, oclusao?: (k: number) => number) {
    const e = unit(base.eixo);
    const a = unit(vetorial(e, Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const b = vetorial(e, a);
    const n = this.div(lados, 6);
    const us = Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2);
    this.grade(
      us,
      perfil.map((_, k) => k),
      (u, k) => {
        const [r, z] = perfil[k];
        return soma(soma(soma(base.origem, a, Math.cos(u) * r), b, Math.sin(u) * r), e, z);
      },
      ac,
      { fechada: true, centro: soma(base.origem, e, perfil.reduce((s, p) => s + p[1], 0) / perfil.length - 0.02), oclusao: oclusao && ((_u, k) => oclusao(k)) },
    );
  }

  /** Um tubo ao longo de uma curva; `achatar` faz dele uma fita. */
  tubo(caminho: (t: number) => V3, o: { raio: number | ((t: number) => number); div: number; lados?: number; ac: Acabamento; achatar?: number; oclusao?: (t: number) => number }) {
    const n = this.div(o.div, 3);
    const lados = Math.max(4, Math.round((o.lados ?? 8) * Math.max(0.6, this.detalhe)));
    const us = Array.from({ length: lados }, (_, k) => (k / lados) * Math.PI * 2);
    const vs = Array.from({ length: n + 1 }, (_, k) => k / n);
    const eixos = vs.map((v) => {
      const d = unit(menos(caminho(Math.min(1, v + 0.01)), caminho(Math.max(0, v - 0.01))));
      const a = unit(vetorial(d, Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]));
      return { a, b: vetorial(d, a), c: caminho(v), r: typeof o.raio === "function" ? o.raio(v) : o.raio };
    });
    const antes = this.idx.length;
    this.grade(
      us,
      vs,
      (u, _v, _i, j) => {
        const { a, b, c, r } = eixos[j];
        return soma(soma(c, a, Math.cos(u) * r), b, Math.sin(u) * r * (o.achatar ?? 1));
      },
      o.ac,
      { fechada: true, oclusao: o.oclusao && ((_u, v) => o.oclusao!(v)) },
    );
    // O sentido das faces do tubo não depende de um centro: confere pela primeira.
    const [i, j, k] = this.idx.slice(antes, antes + 3).map((q) => this.pos.slice(q * 3, q * 3 + 3) as V3);
    if (escalar(vetorial(menos(j, i), menos(k, i)), menos(i, eixos[0].c)) < 0) {
      const de = this.nor.length - us.length * vs.length * 3;
      for (let q = de; q < this.nor.length; q++) this.nor[q] *= -1;
      for (let q = antes; q < this.idx.length; q += 3) [this.idx[q + 1], this.idx[q + 2]] = [this.idx[q + 2], this.idx[q + 1]];
    }
  }

  /** Desenha um lado e repete no outro, com x trocado. */
  espelhar(desenhar: () => void) {
    const v0 = this.pos.length / 3;
    const i0 = this.idx.length;
    desenhar();
    const v1 = this.pos.length / 3;
    const i1 = this.idx.length;
    for (let v = v0; v < v1; v++) {
      this.pos.push(-this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]);
      this.nor.push(-this.nor[v * 3], this.nor[v * 3 + 1], this.nor[v * 3 + 2]);
      this.acab.push(...this.acab.slice(v * 4, v * 4 + 4));
      this.vis.push(-this.vis[v * 3], this.vis[v * 3 + 1], this.vis[v * 3 + 2]);
    }
    const d = v1 - v0;
    for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + d, this.idx[i + 2] + d, this.idx[i + 1] + d);
  }

  /** Quantos vértices já existem: serve para saber onde uma parte começa. */
  get vertices() {
    return this.pos.length / 3;
  }

  pronta(o: { giro: (p: V3, vertice: number) => number; sombra?: (p: V3, n: V3) => number; eixo: V3; halos: Figura["halos"] }): Figura {
    const n = this.vertices;
    const giro = new Float32Array(n);
    const acabamento = Float32Array.from(this.acab);
    for (let v = 0; v < n; v++) {
      const p = this.pos.slice(v * 3, v * 3 + 3) as V3;
      giro[v] = o.giro(p, v);
      if (o.sombra) acabamento[v * 4 + 3] *= o.sombra(p, this.nor.slice(v * 3, v * 3 + 3) as V3);
    }
    return {
      posicoes: Float32Array.from(this.pos),
      normais: Float32Array.from(this.nor),
      indices: Uint32Array.from(this.idx),
      giro,
      acabamento,
      visor: Float32Array.from(this.vis),
      eixo: o.eixo,
      halos: o.halos,
    };
  }
}
