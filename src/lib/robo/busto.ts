// O busto do JARVIS, desenhado por conta: casco em placas que nascem da moldura
// do visor, visor inteiriço em escudo com um bico na testa, discos torneados no
// lugar das orelhas, pescoço sanfonado com cabos e ombreiras em lâminas.
// Só medidas e formas; a luz e o material ficam na cena.

import {
  curva,
  escalar,
  limitar,
  menos,
  mistura,
  Modelador,
  soma,
  suave,
  unit,
  type Acabamento,
  type Superficie,
  type V3,
} from "./malha";
import type { FonteDeFigura } from "./tipos";

const RAD = Math.PI / 180;

const CASCO: Acabamento = { tom: 0.6, aspereza: 0.32 };
const CASCO_ESCURO: Acabamento = { tom: 0.24, aspereza: 0.26 };
/** Placas de metal claro: contrastam com as vizinhas escuras no crânio e no maxilar. */
const CASCO_CLARO: Acabamento = { tom: 0.95, aspereza: 0.4 };
const FRISO: Acabamento = { tom: 1, aspereza: 0.2 };
/** Placas do peito: quase pretas e lisas, para só a borda acender. */
const PEITO: Acabamento = { tom: 0.16, aspereza: 0.26 };
const VAO: Acabamento = { tom: 0.06, aspereza: 0.7 };
const BORRACHA: Acabamento = { tom: 0.1, aspereza: 0.55 };
const CABO: Acabamento = { tom: 0.2, aspereza: 0.35 };
const VIDRO: Acabamento = { tom: 0, aspereza: 0.05 };
const luz = (forca: number): Acabamento => ({ tom: 0.3, aspereza: 0.4, luz: forca });

/* ---------- Cabeça ---------- */

const CAB = { y: 0.36, x: 0.462, cima: 0.625, baixo: 0.63, frente: 0.54, tras: 0.58 };
const CENTRO: V3 = [0, CAB.y, 0];

/** A superfície da cabeça na direção `d`: um ovo com queixo estreito e nuca recolhida. */
function cabeca(d: V3): V3 {
  const e = 2.25;
  const n = (Math.abs(d[0]) ** e + Math.abs(d[1]) ** e + Math.abs(d[2]) ** e) ** (1 / e);
  const [x, y, z] = [d[0] / n, d[1] / n, d[2] / n];
  const k = suave(0.15, -1, y);
  return [
    x * CAB.x * (1 - 0.3 * k),
    CAB.y + y * (y > 0 ? CAB.cima : CAB.baixo),
    z > 0 ? z * CAB.frente * (1 - 0.14 * k) + 0.05 * k : z * CAB.tras * (1 - 0.42 * k) + 0.05 * k,
  ];
}

/** Direção a partir da frente: `a` gira em volta do rosto (0 = testa, 180 = queixo), `b` abre até a nuca. Em graus. */
function direcao(a: number, b: number): V3 {
  const [s, c] = [Math.sin(b * RAD), Math.cos(b * RAD)];
  return [s * Math.sin(a * RAD), s * Math.cos(a * RAD), c];
}

/** O contorno do visor: até que ângulo ele abre em cada direção. Um ponto a cada 15 graus. */
const CONTORNO = [53, 55.5, 58, 62, 69, 74, 72, 68, 65, 62, 58, 54, 52].map((b) => [b]);
function contorno(a: number) {
  const g = Math.abs(((a + 540) % 360) - 180);
  return curva(CONTORNO, g / 180)[0];
}

/** Ponto do casco: `a` em graus, `b` contado a partir do contorno do visor, `alto` para fora. */
function casco(a: number, b: number, alto: number): V3 {
  const p = cabeca(direcao(a, b));
  return soma(p, unit(menos(p, [0, p[1] * 0.6 + CAB.y * 0.4, 0])), alto);
}

/** Um trecho do casco para receber uma placa: de a0 a a1, e de b0 (junto ao visor) até b1 (rumo à nuca). */
function trecho(a0: number, a1: number, b0: number, b1: number | ((a: number) => number), rente = true): Superficie {
  return {
    centro: CENTRO,
    ponto: (s, t) => {
      const a = mistura(a0, a1, s);
      const de = rente ? contorno(a) + b0 : b0;
      return casco(a, mistura(de, typeof b1 === "number" ? b1 : b1(a), t), 0.012);
    },
  };
}

function modelarCabeca(m: Modelador) {
  const volta = (n: number) => Array.from({ length: n }, (_, k) => (k / n) * 360);
  const passos = (n: number) => Array.from({ length: n + 1 }, (_, k) => k / n);

  // O vidro: inteiriço, mais cheio no meio e encaixado na moldura.
  m.grade(
    volta(m.div(84, 36)),
    passos(m.div(26, 10)),
    (a, t) => {
      const p = cabeca(direcao(a, contorno(a) * t));
      return soma(p, unit(menos(p, CENTRO)), 0.03 * (1 - t * t) - 0.012 * t ** 8);
    },
    VIDRO,
    { fechada: true, centro: CENTRO, visor: (p) => [p[0] / CAB.x, (p[1] - CAB.y) / CAB.cima], oclusao: (_a, t) => 1 - 0.7 * suave(0.9, 1, t) },
  );

  // Fundo do casco, visível só nos vãos entre as placas.
  m.grade(volta(m.div(72, 32)), passos(m.div(18, 8)), (a, t) => casco(a, mistura(contorno(a) - 1, 180, t), 0.004), VAO, {
    fechada: true,
    centro: CENTRO,
    oclusao: () => 0.35,
  });

  // A moldura do visor: um friso rolado, com um fio de luz por dentro.
  const moldura = (perfil: [number, number][], ac: Acabamento, oc?: (k: number) => number) =>
    m.grade(volta(m.div(120, 48)), perfil.map((_, k) => k), (a, k) => casco(a, contorno(a) + perfil[k][0], perfil[k][1]), ac, {
      fechada: true,
      centro: CENTRO,
      oclusao: oc && ((_a, k) => oc(k)),
    });
  moldura([[-1.6, -0.012], [-1.3, 0.016], [-0.6, 0.03], [0.4, 0.036]], FRISO, (k) => 0.3 + k * 0.23);
  moldura([[0.4, 0.036], [3.6, 0.04], [4.4, 0.036], [5, 0.024], [5.2, 0]], CASCO, (k) => (k > 3 ? 0.2 : 1));

  // A crista, do bico da testa até a nuca.
  m.placa(trecho(-9.5, 9.5, 6.4, 92), { altura: 0.022, chanfro: 0.007, div: [6, 14], ac: CASCO_CLARO });
  m.placa(trecho(-9.5, 9.5, 95, 142, false), { altura: 0.034, chanfro: 0.007, div: [6, 10], ac: CASCO_ESCURO });

  m.espelhar(() => {
    // Placas do crânio, têmpora e nuca.
    m.placa(trecho(12, 40, 6.4, 89.5), { altura: 0.021, div: [9, 12], ac: CASCO_ESCURO });
    m.placa(trecho(42.4, 68, 6.4, 87.5), { altura: 0.023, div: [9, 9], ac: CASCO_CLARO });
    m.placa(trecho(12, 40, 92.5, 140, false), { altura: 0.02, div: [9, 10], ac: CASCO });
    m.placa(trecho(42.4, 68, 90.5, 136, false), { altura: 0.02, div: [9, 10], ac: CASCO_ESCURO });
    m.placa(trecho(71, 112, 104, 146, false), { altura: 0.02, div: [10, 8], ac: CASCO_ESCURO });
    // Maxilar: duas peças que descem da orelha ao queixo.
    m.placa(trecho(117, 139.6, 6.4, 106), { altura: 0.028, div: [8, 10], ac: CASCO_CLARO });
    m.placa(trecho(142.5, 156, 6.4, 100), { altura: 0.034, div: [6, 9], ac: CASCO_ESCURO });
    // Frisos finos ao longo da têmpora.
    for (const [a, de, ate] of [[26, 97, 134], [55, 95, 130]]) {
      m.tubo((t) => casco(a, mistura(de, ate, t), 0.034), { raio: 0.005, div: 12, lados: 5, ac: FRISO });
    }
  });

  // Mentoneira, com três rasgos de ventilação.
  m.placa(trecho(159, 201, 6.4, 96), {
    altura: 0.044,
    chanfro: 0.01,
    div: [28, 12],
    ac: CASCO,
    relevo: (s, t) => (Math.abs(s - 0.5) < 0.24 && t > 0.2 && t < 0.86 && Math.sin((t - 0.2) * 28.5) > 0.2 ? -0.014 : 0),
  });
}

/* ---------- Orelhas ---------- */

function modelarOrelha(m: Modelador) {
  const base = { origem: [0, CAB.y - 0.05, -0.05] as V3, eixo: [1, 0.03, 0.1] as V3 };
  const fundo = (ks: number[]) => (k: number) => (ks.includes(k) ? 0.12 : 1);
  // Base, aro de fora, anel de luz, miolo e lente, cada um mais para fora.
  m.torno([[0.212, 0.34], [0.212, 0.462], [0.2, 0.482], [0.176, 0.492], [0.17, 0.486], [0.168, 0.45]], 48, base, CASCO_ESCURO, fundo([0, 5]));
  m.torno([[0.163, 0.44], [0.163, 0.522], [0.155, 0.536], [0.133, 0.542], [0.127, 0.536], [0.125, 0.5]], 48, base, FRISO, fundo([0, 5]));
  m.torno([[0.127, 0.51], [0.106, 0.51]], 48, base, luz(0.7));
  m.torno([[0.107, 0.49], [0.107, 0.548], [0.1, 0.56], [0.078, 0.566], [0.056, 0.552], [0.052, 0.536]], 40, base, CASCO, fundo([0, 5]));
  m.torno([[0.052, 0.53], [0.05, 0.546], [0.036, 0.56], [0.016, 0.566], [0, 0.567]], 28, base, VIDRO);
  // Oito parafusos no aro de fora.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8 + 1 / 16) * Math.PI * 2;
    m.torno([[0.008, 0.47], [0.008, 0.49], [0.0055, 0.493], [0, 0.493]], 7, { ...base, origem: soma(base.origem, [0, Math.sin(a) * 0.189, Math.cos(a) * 0.189]) }, FRISO);
  }
  // A lâmina que sai do disco e acompanha o crânio até a nuca.
  m.placa(
    {
      centro: [0, CAB.y, -0.1],
      ponto: (s, t) => {
        const ang = mistura(48, 168, t) * RAD;
        const r = 0.224 + s * mistura(0.06, 0.03, t);
        return [0.47 - s * 0.03 - 0.035 * suave(0.5, 1, t), base.origem[1] + Math.sin(ang) * r, base.origem[2] + Math.cos(ang) * r];
      },
    },
    { altura: 0.02, chanfro: 0.005, fundo: 0.05, div: [2, 18], ac: FRISO },
  );
}

/* ---------- Pescoço ---------- */

const PESCOCO = { topo: -0.1, base: -0.38, z: -0.05 };

function modelarPescoco(m: Modelador) {
  const n = m.div(72, 28);
  const volta = Array.from({ length: m.div(40, 18) }, (_, k, ) => (k / m.div(40, 18)) * Math.PI * 2);
  // Sanfona: anéis macios, mais largos perto dos ombros.
  m.grade(
    volta,
    Array.from({ length: n + 1 }, (_, k) => k / n),
    (u, t) => {
      const r = 0.19 + 0.04 * t * t + 0.011 * Math.abs(Math.sin(t * Math.PI * 7)) ** 0.6;
      return [Math.sin(u) * r, mistura(PESCOCO.topo, PESCOCO.base, t), PESCOCO.z + Math.cos(u) * r * 0.95];
    },
    BORRACHA,
    { fechada: true, centro: [0, -0.28, PESCOCO.z], oclusao: (_u, t) => 0.25 + 0.75 * Math.abs(Math.sin(t * Math.PI * 7)) ** 0.8 },
  );
  m.espelhar(() => {
    // Cabos do crânio ao colarinho; os mais grossos por fora.
    [[30, 0.02, 0.03], [52, 0.028, 0.05], [78, 0.022, 0.07], [104, 0.028, 0.06]].forEach(([ang, raio, folga], k) => {
      const a = ang * RAD;
      const em = (t: number): V3 => {
        const r = mistura(0.21, 0.275, t * t) + folga * Math.sin(Math.PI * t) * 0.6;
        const g = a + 0.12 * Math.sin(Math.PI * t) * (k % 2 ? 1 : -1);
        return [Math.sin(g) * r, mistura(PESCOCO.topo + 0.02, PESCOCO.base - 0.01, t), PESCOCO.z + Math.cos(g) * r];
      };
      m.tubo(em, { raio, div: 16, lados: 8, ac: k % 2 ? CABO : BORRACHA });
      for (const t of [0.62]) {
        m.tubo((q) => em(t + (q - 0.5) * 0.07), { raio: (q) => raio + 0.006 * suave(0, 0.2, q) * suave(1, 0.8, q), div: 5, lados: 8, ac: CASCO });
      }
    });
  });
}

/* ---------- Ombros ---------- */

/** O tronco em cortes, do pescoço ao braço: meia largura, meia profundidade, altura. */
const CORTES = [
  [0.25, 0.225, -0.33],
  [0.37, 0.28, -0.365],
  [0.56, 0.32, -0.42],
  [0.76, 0.345, -0.49],
  [0.93, 0.35, -0.6],
  [1.0, 0.34, -0.77],
  [0.98, 0.32, -1],
  [0.94, 0.3, -1.25],
];

/** `ang` em graus em volta do pescoço (0 = peito, 90 = ombro); `h` de 0 (gola) a 1 (base). */
function tronco(ang: number, h: number): V3 {
  const [a, c, y] = curva(CORTES, h);
  const [s, k] = [Math.sin(ang * RAD), Math.cos(ang * RAD)];
  const e = 2 / 2.4;
  const frente = Math.max(0, k);
  return [
    Math.sign(s) * Math.abs(s) ** e * a,
    y - (0.34 * frente ** 1.5 + 0.1 * Math.max(0, -k)) * suave(0, 0.55, h) * (1 - 0.6 * suave(0.6, 1, h)),
    PESCOCO.z + Math.sign(k) * Math.abs(k) ** e * c * (1 + 0.12 * frente * suave(0.2, 0.6, h)),
  ];
}

function trechoTronco(a0: number, a1: number, h0: number, h1: number, alto = 0, torcer = 0): Superficie {
  return {
    centro: [0, -1.2, PESCOCO.z],
    ponto: (s, t) => {
      const h = mistura(h0, h1, t) + torcer * (s - 0.5);
      const p = tronco(mistura(a0, a1, s), h);
      return soma(p, unit([p[0] * 0.55, 0.62, (p[2] - PESCOCO.z) * 1.2]), alto);
    },
  };
}

/** O decote da armadura: a altura (em `h`) onde o peitoral começa, em V, para cada ângulo. */
const decote = (ang: number) => 0.405 - 0.25 * Math.min(1, Math.hypot(ang, 3) / 44) ** 0.8;

/** Um trecho do peito que acompanha o decote, entre duas distâncias dele. */
function trechoPeito(a0: number, a1: number, d0: number, d1: number, alto = 0): Superficie {
  return {
    centro: [0, -1.2, PESCOCO.z],
    ponto: (s, t) => {
      const ang = mistura(a0, a1, s);
      const p = tronco(ang, Math.min(1, decote(ang) + mistura(d0, d1, t)));
      return soma(p, unit([p[0] * 0.4, 0.5, (p[2] - PESCOCO.z) * 1.6]), alto);
    },
  };
}

function modelarOmbros(m: Modelador) {
  const n = m.div(64, 28);
  m.grade(
    Array.from({ length: n }, (_, k) => (k / n) * 360),
    Array.from({ length: m.div(84, 24) + 1 }, (_, k) => k / m.div(84, 24)),
    (a, h) => {
      // Malha de baixo: sulcos finos que seguem a gola, visíveis no decote.
      const p = tronco(a, h);
      return soma(p, unit([p[0], 0.4, p[2] - PESCOCO.z]), h < 0.5 ? 0.007 * Math.sin(h * 150) : 0);
    },
    BORRACHA,
    { fechada: true, centro: [0, -1.2, PESCOCO.z], oclusao: (_a, h) => (h < 0.5 ? 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(h * 150)) : 0.4) },
  );
  // Gola: um aro chanfrado com um fio de luz.
  const aro = (perfil: [number, number][], ac: Acabamento, oc?: (k: number) => number) =>
    m.grade(Array.from({ length: m.div(72, 32) }, (_, k, ) => (k / m.div(72, 32)) * 360), perfil.map((_, k) => k), (a, k) => {
      const p = tronco(a, 0.04);
      const fora = unit([p[0], 0, p[2] - PESCOCO.z]);
      return soma(soma(p, fora, perfil[k][0]), [0, 1, 0], perfil[k][1] - 0.05 * Math.max(0, Math.cos(a * RAD)));
    }, ac, { fechada: true, centro: [0, -0.5, PESCOCO.z], oclusao: oc && ((_a, k) => oc(k)) });
  aro([[-0.03, -0.03], [-0.03, 0.03], [-0.022, 0.04], [0.004, 0.04], [0.014, 0.03]], CASCO, (k) => (k ? 1 : 0.1));
  aro([[0.014, 0.03], [0.018, 0.018]], luz(0.5));
  aro([[0.018, 0.018], [0.036, 0.012], [0.046, -0.002], [0.05, -0.05]], CASCO_ESCURO, (k) => (k === 3 ? 0.1 : 1));

  // O fecho do peito, com um traço de luz deitado, como o do visor.
  m.placa(trechoPeito(-5, 5, -0.03, 0.15, 0.012), { altura: 0.045, chanfro: 0.011, fundo: 0.05, div: [6, 5], ac: CASCO });
  m.placa(trechoPeito(-2.8, 2.8, 0.04, 0.049, 0.062), { altura: 0.006, chanfro: 0.002, div: [6, 1], ac: luz(0.9) });
  m.espelhar(() => {
    // Peitoral: a borda do decote, a clavícula e o peito, um degrau abaixo do outro.
    m.placa(trechoPeito(5.8, 43, -0.022, 0.012, 0.02), { altura: 0.03, chanfro: 0.006, fundo: 0.05, div: [24, 1], ac: FRISO });
    m.placa(trechoPeito(5.8, 43, 0.022, 0.17, 0.005), { altura: 0.03, chanfro: 0.009, div: [22, 6], ac: CASCO_ESCURO });
    m.placa(trechoPeito(5.8, 40, 0.185, 0.6), { altura: 0.026, chanfro: 0.01, div: [18, 8], ac: PEITO });
    for (const [a, d] of [[11, 0.05], [38, 0.045], [38, 0.145]]) {
      const p = trechoPeito(a, a, d, d, 0.036).ponto(0, 0);
      m.torno([[0.011, -0.01], [0.011, 0.002], [0.008, 0.005], [0.004, 0.005], [0, 0.001]], 10, { origem: p, eixo: [p[0] * 0.4, 0.5, (p[2] - PESCOCO.z) * 1.6] }, FRISO);
    }
    // Um traço de luz curto em cada clavícula, junto à ombreira.
    m.placa(trechoPeito(30, 36, 0.155, 0.162, 0.034), { altura: 0.004, chanfro: 0.001, div: [6, 1], ac: luz(0.8) });
    // Cabos que somem por dentro do decote.
    for (const [de, ate, raio] of [[13, 5.5, 0.02], [25, 13, 0.015]]) {
      m.tubo((t) => {
        const ang = mistura(de, ate, t);
        const p = tronco(ang, mistura(0.04, decote(ate) + 0.02, t));
        return soma(p, [0, 0.4, 1], 0.022 + 0.02 * Math.sin(Math.PI * t));
      }, { raio, div: 14, lados: 8, ac: CABO });
    }
    // Aletas do trapézio: lâminas finas que cruzam da frente às costas.
    for (let k = 0; k < 7; k++) {
      const h = 0.13 + k * 0.042;
      m.placa(trechoTronco(47 - k * 0.6, 126, h, h + 0.018, 0, 0.02), { altura: 0.034 + k * 0.004, chanfro: 0.004, fundo: 0.01, div: [18, 1], ac: k % 2 ? CASCO : FRISO });
    }
    // Ombreira: três lâminas que se afastam do braço, uma saindo de baixo da outra.
    [[45, 136, 0.44, 0.56, 0.085], [42, 138, 0.545, 0.68, 0.06], [44, 136, 0.665, 0.84, 0.035]].forEach(([a0, a1, h0, h1, alto], k) => {
      m.placa(trechoTronco(a0, a1, h0, h1, alto), { altura: 0.03, chanfro: 0.009, fundo: 0.06, div: [20, 6], ac: k === 1 ? CASCO_ESCURO : CASCO });
      m.tubo((t) => trechoTronco(a0 + 3, a1 - 3, h1 - 0.018, h1 - 0.018, alto + 0.032).ponto(t, 0), { raio: 0.006, div: 24, lados: 5, ac: FRISO });
      // Nervuras na frente de cada lâmina.
      for (let q = 0; q < 5; q++) {
        const a = a0 + 6 + q * 4;
        m.placa(trechoTronco(a, a + 1.8, h0 + 0.03, h1 - 0.035, alto + 0.03), { altura: 0.01, chanfro: 0.003, fundo: 0.006, div: [1, 4], ac: FRISO });
      }
    });
    // Um disco na junta do ombro, irmão do da orelha.
    const junta = trechoTronco(66, 66, 0.5, 0.5, 0.115).ponto(0, 0);
    const base = { origem: junta, eixo: [0.32, 0.6, 0.75] as V3 };
    m.torno([[0.062, -0.05], [0.062, 0.006], [0.056, 0.013], [0.044, 0.013], [0.042, 0.002]], 28, base, FRISO, (k) => (k % 4 ? 1 : 0.15));
    m.torno([[0.042, 0.004], [0.026, 0.004]], 28, base, luz(0.5));
    m.torno([[0.027, 0], [0.027, 0.014], [0.02, 0.02], [0, 0.021]], 20, base, CASCO_ESCURO);
  });
}

/* ---------- O conjunto ---------- */

/** Quanto a cabeça tapa da luz em `p`: a fórmula de oclusão de uma esfera. */
function sombraDaCabeca(p: V3, n: V3) {
  const d = menos([0, 0.3, 0.02], p);
  const dist = Math.hypot(...d);
  const tapa = Math.max(0, escalar(n, unit(d))) * Math.min(1, (0.52 / dist) ** 2);
  return 1 - 0.9 * limitar(tapa * 1.3);
}

export const bustoProcedural: FonteDeFigura = (detalhe) => {
  const m = new Modelador(limitar(detalhe, 0.3, 1));
  modelarCabeca(m);
  m.espelhar(() => modelarOrelha(m));
  const fimDaCabeca = m.vertices;
  modelarPescoco(m);
  const fimDoPescoco = m.vertices;
  modelarOmbros(m);
  return m.pronta({
    eixo: [0, -0.05, PESCOCO.z],
    // O pescoço torce: solto em cima, preso embaixo.
    giro: (p, v) => (v < fimDaCabeca ? 1 : v < fimDoPescoco ? suave(PESCOCO.base + 0.02, PESCOCO.topo, p[1]) : 0),
    sombra: (p, n) => (p[1] < -0.05 ? sombraDaCabeca(p, n) : 1),
    halos: [-1, 1].map((l) => ({ centro: [l * 0.55, CAB.y - 0.045, 0] as V3, raio: 0.24, giro: 1 })),
  });
};
