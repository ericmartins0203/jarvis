// O busto do JARVIS, original e desenhado por conta: cabeça larga e baixa, visor
// oval recuado, olhos em anéis de tamanhos diferentes, discos no lugar das
// orelhas, antena torta e ombros em placa. Tudo é linha (como as curvas de
// nível de um mapa) e os pontos são distribuídos por igual ao longo delas.

import { GRUPO, type FonteDePontos } from "./tipos";

type V3 = [number, number, number];
interface Linha {
  pontos: V3[];
  normais: V3[];
  grupo: number;
  /** Quantos pontos por comprimento, em relação às curvas do corpo. */
  densidade: number;
  /** Quanto acompanha o olhar (padrão: 1, a cabeça). */
  giro?: number;
}

const VOLTA = Math.PI * 2;
const unit = ([x, y, z]: V3): V3 => {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
};
const potencia = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/* ---------- Cabeça ---------- */

const CAB = { y: 0.3, alt: 0.43, larg: 0.72, prof: 0.55, quina: 3.4 };
const VISOR = { y: 0.3, larg: 0.53, alt: 0.255, recuo: 0.075 };

/** Meia largura e meia profundidade da cabeça na altura y (mais larga em cima). */
function secao(y: number) {
  const t = Math.min(1, Math.abs((y - CAB.y) / CAB.alt));
  const s = (1 - t ** CAB.quina) ** (1 / CAB.quina);
  const topo = 1 + 0.09 * ((y - CAB.y) / CAB.alt);
  return { a: CAB.larg * s * topo, c: CAB.prof * s };
}

/** O z da frente da cabeça em (x, y). */
function frente(x: number, y: number) {
  const { a, c } = secao(y);
  if (a <= 0 || Math.abs(x) >= a) return 0;
  return c * (1 - Math.abs(x / a) ** 2.8) ** (1 / 2.8);
}

function normalDaCabeca([x, y, z]: V3): V3 {
  const { a, c } = secao(y);
  const e = 1.8;
  return unit([
    potencia(x / Math.max(a, 0.05), e) / CAB.larg,
    potencia((y - CAB.y) / CAB.alt, CAB.quina - 1) / CAB.alt,
    potencia(z / Math.max(c, 0.05), e) / CAB.prof,
  ]);
}

const noVisor = (x: number, y: number, folga = 1) =>
  Math.abs(x / (VISOR.larg * folga)) ** 2.5 + Math.abs((y - VISOR.y) / (VISOR.alt * folga)) ** 2.5 < 1;

function cabeca(niveis: number): Linha[] {
  const linhas: Linha[] = [];
  for (let i = 0; i < niveis; i++) {
    // Mais curvas perto do topo e da base, onde a cabeça se fecha.
    const f = -Math.PI / 2 + ((i + 0.5) / niveis) * Math.PI;
    const y = CAB.y + CAB.alt * potencia(Math.sin(f), 0.86);
    const { a, c } = secao(y);
    let atual: V3[] = [];
    const fechar = () => {
      if (atual.length > 1) linhas.push({ pontos: atual, normais: atual.map(normalDaCabeca), grupo: GRUPO.corpo, densidade: 1 });
      atual = [];
    };
    for (let k = 0; k <= 240; k++) {
      const u = -Math.PI / 2 + (k / 240) * VOLTA; // começa nas costas
      const p: V3 = [a * potencia(Math.cos(u), 2 / 2.8), y, c * potencia(Math.sin(u), 2 / 2.8)];
      if (p[2] > 0 && noVisor(p[0], p[1], 1.1)) fechar();
      else atual.push(p);
    }
    fechar();
  }
  return linhas;
}

function visor(niveis: number): Linha[] {
  const linhas: Linha[] = [];
  // A borda: três contornos que descem da casca para o fundo.
  for (const [folga, recuo, densidade] of [[1.1, 0, 3], [1.05, 0.02, 1.6], [1, VISOR.recuo, 2.2]]) {
    const pontos: V3[] = [];
    for (let k = 0; k <= 200; k++) {
      const u = (k / 200) * VOLTA;
      const x = VISOR.larg * folga * potencia(Math.cos(u), 0.8);
      const y = VISOR.y + VISOR.alt * folga * potencia(Math.sin(u), 0.8);
      pontos.push([x, y, frente(x, y) - recuo]);
    }
    linhas.push({ pontos, normais: pontos.map((p) => unit([p[0] * 0.5, (p[1] - VISOR.y) * 0.6, 1])), grupo: GRUPO.contorno, densidade });
  }
  // O fundo, quase vazio: poucas linhas, para os olhos se destacarem.
  for (let i = 1; i < niveis; i++) {
    const y = VISOR.y - VISOR.alt + (2 * VISOR.alt * i) / niveis;
    const pontos: V3[] = [];
    for (let k = 0; k <= 80; k++) {
      const x = VISOR.larg * (-1 + k / 40);
      if (noVisor(x, y, 0.97)) pontos.push([x, y, frente(x, y) - VISOR.recuo]);
    }
    if (pontos.length > 1) linhas.push({ pontos, normais: pontos.map(() => [0, 0, 0.35]), grupo: GRUPO.corpo, densidade: 0.4 });
  }
  return linhas;
}

/* ---------- Anéis: olhos, orelhas, antena, pescoço ---------- */

/** Um círculo de raio r em torno de `centro`, no plano dos eixos u e v. */
function anel(centro: V3, r: number, u: V3, v: V3, normal: (dir: V3) => V3, grupo: number, densidade: number): Linha {
  const pontos: V3[] = [];
  const normais: V3[] = [];
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * VOLTA;
    const dir: V3 = [0, 1, 2].map((i) => u[i] * Math.cos(a) + v[i] * Math.sin(a)) as V3;
    pontos.push([centro[0] + dir[0] * r, centro[1] + dir[1] * r, centro[2] + dir[2] * r]);
    normais.push(normal(dir));
  }
  return { pontos, normais, grupo, densidade };
}

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

function olho(x: number, raio: number): Linha[] {
  const z = frente(x, VISOR.y) - VISOR.recuo + 0.03;
  const c: V3 = [x, VISOR.y, z];
  return [
    [1, 2.6],
    [0.93, 2.6],
    [0.68, 1.6],
    [0.42, 3],
    [0.33, 3],
    [0.23, 3],
    [0.12, 3],
  ].map(([f, d]) => anel(c, raio * f, X, Y, () => Z, GRUPO.olhos, d));
}

function orelha(lado: 1 | -1): Linha[] {
  const base = secao(CAB.y).a;
  const n: V3 = [lado, 0, 0];
  const linhas: Linha[] = [];
  const parede = (d: V3): V3 => unit([lado * 0.25, d[1], d[2]]);
  for (const dx of [-0.02, 0.02, 0.06, 0.1]) linhas.push(anel([lado * (base + dx), CAB.y, 0], 0.215, Y, Z, parede, GRUPO.contorno, 1.3));
  for (const r of [0.215, 0.18, 0.145, 0.085, 0.05, 0.02]) {
    linhas.push(anel([lado * (base + (r < 0.1 ? 0.125 : 0.1)), CAB.y, 0], r, Y, Z, () => n, GRUPO.corpo, 1.6));
  }
  return linhas;
}

function antena(): Linha[] {
  const pe: V3 = [0.27, CAB.y + CAB.alt * 0.97, -0.04];
  const ponta: V3 = [0.4, 1.0, -0.04];
  const linhas: Linha[] = [];
  const eixo = unit([ponta[0] - pe[0], ponta[1] - pe[1], 0]);
  const lado: V3 = [eixo[1], -eixo[0], 0];
  const radial = (d: V3) => d;
  for (const [t, r] of [[0, 0.075], [0.05, 0.07], [0.1, 0.045]]) {
    const c: V3 = [pe[0] + (ponta[0] - pe[0]) * t, pe[1] + (ponta[1] - pe[1]) * t, pe[2]];
    linhas.push(anel(c, r, lado, Z, radial, GRUPO.contorno, 1.5));
  }
  for (const s of [-1, 1]) {
    const d = 0.011 * s;
    linhas.push({
      pontos: [0, 1].map((t) => [pe[0] + (ponta[0] - pe[0]) * t * 0.82 + lado[0] * d, pe[1] + (ponta[1] - pe[1]) * t * 0.82 + lado[1] * d, pe[2]]),
      normais: [Z, Z],
      grupo: GRUPO.contorno,
      densidade: 2,
    });
  }
  // A ponta é um disco de frente, como um botão.
  for (const r of [0.062, 0.052, 0.036, 0.018]) linhas.push(anel(ponta, r, X, Y, () => Z, GRUPO.antena, 2.6));
  return linhas;
}

function pescoco(): Linha[] {
  const linhas: Linha[] = [];
  const raios = [0.27, 0.285, 0.31];
  raios.forEach((r, i) => {
    const y = CAB.y - CAB.alt - 0.05 - i * 0.082;
    // Cada gomo é um tubo: linhas em volta do seu perfil.
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k / 4) * Math.PI;
      linhas.push(
        anel([0, y + 0.034 * Math.sin(a), 0], r + 0.03 * Math.cos(a), X, Z, (d) => unit([d[0] * Math.cos(a), Math.sin(a), d[2] * Math.cos(a)]), GRUPO.corpo, 1),
      );
      // Torce aos poucos, do ombro até a cabeça.
      linhas[linhas.length - 1].giro = 0.75 - i * 0.25;
    }
  });
  return linhas;
}

/* ---------- Ombros ---------- */

const OMBRO = { topo: -0.41, base: -1.0 };

function ombros(niveis: number): Linha[] {
  const linhas: Linha[] = [];
  const secaoDoOmbro = (t: number) => {
    // Sobe rápido até a quina e desce quase reto: uma placa, não um morro.
    const abre = 1 - (1 - Math.min(1, t / 0.42)) ** 2.2;
    return { a: 0.34 + 0.66 * abre - 0.05 * Math.max(0, t - 0.42), c: 0.3 + 0.14 * abre };
  };
  const contorno = (t: number, densidade: number, grupo: number) => {
    const { a, c } = secaoDoOmbro(t);
    const d = secaoDoOmbro(Math.min(1, t + 0.02));
    const y = OMBRO.topo + (OMBRO.base - OMBRO.topo) * t;
    const inclina = (d.a - a) / (0.02 * (OMBRO.topo - OMBRO.base));
    const pontos: V3[] = [];
    const normais: V3[] = [];
    for (let k = 0; k <= 200; k++) {
      const u = -Math.PI / 2 + (k / 200) * VOLTA;
      const cx = potencia(Math.cos(u), 2 / 3.2);
      const cz = potencia(Math.sin(u), 2 / 3.2);
      pontos.push([a * cx, y, c * cz]);
      normais.push(unit([potencia(cx, 2.2) / a, Math.max(0, inclina) * 0.9, potencia(cz, 2.2) / c]));
    }
    linhas.push({ pontos, normais, grupo, densidade });
  };
  for (let i = 0; i < niveis; i++) contorno(((i + 0.5) / niveis) ** 1.25, 1, GRUPO.corpo);
  contorno(0, 2.4, GRUPO.contorno);
  // As emendas que separam os ombros do peito, abrindo para baixo.
  for (const lado of [-1, 1]) {
    for (const folga of [0, 0.022]) {
      const pontos: V3[] = [];
      for (let k = 0; k <= 60; k++) {
        const t = 0.1 + (k / 60) * 0.9;
        const { a, c } = secaoDoOmbro(t);
        const x = 0.3 + 0.24 * t ** 0.7 + folga;
        pontos.push([lado * x, OMBRO.topo + (OMBRO.base - OMBRO.topo) * t, c * (1 - Math.min(1, x / a) ** 3.2) ** (1 / 3.2)]);
      }
      linhas.push({ pontos, normais: pontos.map(() => unit([lado * 0.2, 0.3, 1])), grupo: GRUPO.contorno, densidade: 1.5 });
    }
  }
  return linhas;
}

/* ---------- Juntar ---------- */

/** Gerador simples com semente fixa: o robô sai igual toda vez. */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const bustoProcedural: FonteDePontos = (quantidade) => {
  // Com menos pontos, menos curvas: o espaço entre elas acompanha o espaço entre os pontos.
  const f = Math.sqrt(quantidade / 9000);
  const niveis = (n: number) => Math.max(6, Math.round(n * f));
  const linhas = [
    ...cabeca(niveis(31)),
    ...visor(niveis(13)),
    ...olho(-0.225, 0.15),
    ...olho(0.235, 0.11),
    ...orelha(1),
    ...orelha(-1),
    ...antena(),
    ...pescoco(),
    ...ombros(niveis(15)).map((l) => ({ ...l, giro: 0.08 })),
  ];

  const trechos: { l: Linha; i: number; comprimento: number }[] = [];
  let total = 0;
  for (const l of linhas) {
    for (let i = 1; i < l.pontos.length; i++) {
      const [a, b] = [l.pontos[i - 1], l.pontos[i]];
      const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * l.densidade;
      trechos.push({ l, i, comprimento });
      total += comprimento;
    }
  }

  const posicoes = new Float32Array(quantidade * 3);
  const normais = new Float32Array(quantidade * 3);
  const giro = new Float32Array(quantidade);
  const grupos = new Uint8Array(quantidade);
  const acaso = sorteio(2412);
  let t = 0;
  let inicio = 0;
  for (let n = 0; n < quantidade; n++) {
    const alvo = ((n + 0.5) / quantidade) * total;
    while (t < trechos.length - 1 && inicio + trechos[t].comprimento < alvo) inicio += trechos[t++].comprimento;
    const { l, i, comprimento } = trechos[t];
    const k = comprimento ? Math.min(1, (alvo - inicio) / comprimento) : 0;
    for (let e = 0; e < 3; e++) {
      posicoes[n * 3 + e] = l.pontos[i - 1][e] * (1 - k) + l.pontos[i][e] * k + (acaso() - 0.5) * 0.003;
      normais[n * 3 + e] = l.normais[i - 1][e] * (1 - k) + l.normais[i][e] * k;
    }
    grupos[n] = l.grupo;
    giro[n] = l.giro ?? 1;
  }
  return { posicoes, grupos, normais, giro };
};
