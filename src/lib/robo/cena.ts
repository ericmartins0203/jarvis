// A cena em three.js: uma malha com material próprio, uma chamada de desenho para
// o robô e outra para os brilhos. Só roda no navegador e é carregada depois da
// página (veja src/app/inicio/robo.tsx).

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { EstadoDoRobo, FonteDeFigura } from "./tipos";

export interface Cena {
  estado(e: EstadoDoRobo): void;
  /** Para onde olhar, de -1 a 1 em cada eixo (y para cima). */
  olhar(x: number, y: number): void;
  pausar(): void;
  retomar(): void;
  redimensionar(largura: number, altura: number): void;
  /** Sem animação: desenha um quadro só quando algo muda. */
  parar(parada: boolean): void;
  descartar(): void;
}

export interface OpcoesDaCena {
  fonte: FonteDeFigura;
  /** De 0 a 1: quantos triângulos pedir à fonte. */
  detalhe: number;
  dprMax: number;
  /** Sem o anel em volta: o busto ocupa a área toda. */
  deBusto?: boolean;
  /** Teto de quadros por segundo com o mouse em movimento. */
  fps: number;
  parada: boolean;
  estado?: EstadoDoRobo;
  /** O navegador tirou o WebGL da página. */
  aoPerder?: () => void;
}

const GIRAR = /* glsl */ `
  uniform vec2 olhar;
  uniform vec3 eixo;
  // Vira o ponto (ou a normal) para onde a cabeça olha.
  vec3 virar(vec3 v, vec2 a) {
    vec2 s = sin(a), c = cos(a);
    v = vec3(v.x, c.x * v.y - s.x * v.z, s.x * v.y + c.x * v.z);
    return vec3(c.y * v.x + s.y * v.z, v.y, c.y * v.z - s.y * v.x);
  }
`;

const VERTICE = /* glsl */ `
  attribute float giro;
  attribute vec4 acabamento;
  attribute vec3 visor;
  uniform float respiro;
  ${GIRAR}
  varying vec3 vPos, vNormal, vVisor, vObjeto;
  varying vec4 vAcab;
  void main() {
    vec3 p = position;
    // Respira: o peito sobe um pouco e leva a cabeça junto.
    p.y += respiro * 0.006 * smoothstep(-1.3, -0.5, p.y);
    p = virar(p - eixo, olhar * giro) + eixo;
    vNormal = virar(normal, olhar * giro);
    vPos = p;
    vObjeto = position;
    vVisor = visor;
    vAcab = acabamento;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENTO = /* glsl */ `
  uniform float alerta, pulso, abertura;
  uniform vec2 mira, olhar;
  uniform vec3 ciano, aviso;
  varying vec3 vPos, vNormal, vVisor, vObjeto;
  varying vec4 vAcab;

  const vec3 AZUL = vec3(0.06, 0.42, 0.95);

  // Uma caixa de luz: retângulo no céu, com a borda borrada pela aspereza.
  float caixa(vec2 a, vec2 centro, vec2 meia, float k) {
    vec2 d = abs(a - centro) - meia;
    vec2 m = smoothstep(vec2(k), vec2(-k), d);
    return m.x * m.y;
  }

  // O estúdio que o robô reflete, todo calculado: contraluz dos dois lados,
  // uma janela alta à esquerda, uma luz de teto e um chão quase preto.
  vec3 estudio(vec3 r, float asp, float vidro) {
    float k = 0.025 + asp * 0.8;
    float az = atan(r.x, r.z), el = asin(clamp(r.y, -1.0, 1.0));
    vec3 c = mix(vec3(0.0, 0.002, 0.004), vec3(0.012, 0.04, 0.06), smoothstep(-0.5, 1.2, el));
    c += vec3(0.4, 0.8, 1.0) * 0.9 * smoothstep(1.05 - k * 0.6, 1.2 + k * 0.4, el) * (1.0 - vidro);
    // Contraluz: forte e ciano à esquerda, mais azul e fraca à direita.
    c += ciano * 3.0 * caixa(vec2(az, el), vec2(-2.35, 0.35), vec2(0.24, 0.7), k * 0.8 + vidro * 0.3) * (1.0 - 0.6 * vidro);
    c += AZUL * 2.6 * caixa(vec2(az, el), vec2(2.35, 0.3), vec2(0.24, 0.7), k * 0.8 + vidro * 0.3) * (1.0 - 0.75 * vidro);
    // A janela: no vidro, um painel aceso embaixo, de corte vivo de um lado e macio do outro.
    float dentro = smoothstep(-0.02, 0.02, az + 1.42 + 0.25 * el) * smoothstep(-0.42, -1.25, az) * smoothstep(-0.75, -0.1, el) * smoothstep(1.15, 0.1, el);
    c += mix(vec3(0.4, 0.78, 1.0) * caixa(vec2(az, el), vec2(-0.92, 0.36), vec2(0.24, 0.6), k), vec3(0.06, 0.5, 0.95) * 4.2 * dentro, vidro);
    c += AZUL * mix(0.4, 1.6, vidro) * caixa(vec2(az, el), vec2(1.15, 0.2), vec2(0.03, 0.55), k);
    return c;
  }

  float ruido(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    #define H(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5453)
    return mix(mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
               mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z);
  }

  float traco(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
  }

  // Trilhas por dentro do vidro: feixes que entram pelas laterais, dobram e
  // terminam num ponto. Acabamento, não dado: o meio do visor fica limpo, e um
  // lado tem mais em cima e o outro mais embaixo, para não parecerem bigodes.
  float trilhas(vec2 p) {
    int embaixo = p.x > 0.0 ? 5 : 1, emCima = p.x > 0.0 ? 1 : 3;
    p.x = abs(p.x);
    float perto = 1.0, no = 1.0;
    for (int i = 0; i < 5; i++) {
      float k = float(i);
      if (i < emCima) {
        vec2 e = vec2(0.5 + 0.05 * k, 0.4 + 0.055 * k);
        vec2 g = e + vec2(-0.09, 0.09);
        perto = min(perto, min(traco(p, vec2(1.0, e.y), e), traco(p, e, g)));
        no = min(no, abs(length(p - g - vec2(-0.01, 0.01)) - 0.011));
      }
      if (i >= embaixo) continue;
      vec2 b = vec2(0.5 - 0.02 * k, -0.2 - 0.06 * k);
      vec2 c = b + vec2(-0.07 - 0.012 * k);
      vec2 d = c - vec2(0.05 + 0.1 * fract(k * 0.618), 0.0);
      perto = min(perto, min(traco(p, vec2(1.0, b.y), b), min(traco(p, b, c), traco(p, c, d))));
      no = min(no, abs(length(p - d + vec2(0.014, 0.0)) - 0.011));
    }
    float w = fwidth(p.y) * 1.2;
    return max(smoothstep(0.0025 + w, 0.0, perto), smoothstep(0.003 + w, 0.0, no)) * smoothstep(0.03, 0.008, w);
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vPos);
    float nv = clamp(dot(n, v), 0.0, 1.0);
    vec3 r = reflect(-v, n);
    float tom = vAcab.x, luz = vAcab.z, oc = vAcab.w;
    float vidro = step(0.5, vVisor.z);
    float asp = clamp(vAcab.y + (1.0 - vidro) * 0.16 * (ruido(vObjeto * 26.0) - 0.5), 0.03, 1.0);
    // Onde a superfície curva mais depressa que os pixels (frisos, chanfros), o
    // brilho se espalha em vez de cintilar.
    float quina = min(1.0, length(fwidth(n)) * 1.1) * (1.0 - vidro);
    asp = min(1.0, asp + 0.45 * quina);
    vec3 acento = mix(ciano, aviso, alerta);

    vec3 f0 = mix(vec3(0.035), vec3(0.36, 0.47, 0.54), tom);
    float fresnel = pow(1.0 - nv, 5.0);
    vec3 f = f0 + (max(vec3(1.0 - asp), f0) - f0) * fresnel;
    vec3 base = mix(vec3(0.003, 0.005, 0.007), vec3(0.016, 0.030, 0.040), tom) * (1.0 - vidro);

    // Difusa: um céu fraco e a luz da janela.
    float janela = max(0.0, dot(n, normalize(vec3(-0.75, 0.5, 0.6))));
    vec3 cor = base * (0.25 + 0.5 * (n.y * 0.5 + 0.5) + 0.9 * janela * vec3(0.7, 0.92, 1.0)) * oc;
    cor += estudio(r, asp, vidro) * f * oc * oc;
    // Contraluz: acende a borda que olha para trás e para cima.
    float atras = smoothstep(-0.25, 0.7, -n.z + 0.55 * n.y + 0.45 * abs(n.x));
    vec3 contra = mix(ciano, AZUL, smoothstep(-0.3, 0.6, n.x));
    cor += contra * pow(1.0 - nv, 3.6) * atras * 1.2 * (1.0 - 0.45 * quina) * oc * (1.0 - 0.75 * vidro);
    // Em alerta, um vermelho rasante por baixo.
    cor += aviso * alerta * 0.12 * pow(1.0 - nv, 2.0) * max(0.0, -n.y + 0.2) * oc * (1.0 - vidro);

    if (vidro > 0.5) {
      // A linha de luz acompanha o olhar por dentro do vidro.
      vec2 p = vVisor.xy - mira;
      float meia = mix(0.52, 0.34, alerta);
      float ponta = smoothstep(meia, meia * 0.55, abs(p.x));
      float fina = mix(0.011, 0.017, alerta) * abertura;
      float d = abs(p.y);
      float nucleo = smoothstep(fina * 1.5, fina * 0.5, d) * ponta;
      float brilho = exp(-d * 13.0) * smoothstep(meia * 1.5, 0.0, abs(p.x));
      cor += (mix(acento, vec3(1.0), 0.55) * 1.9 * nucleo + acento * mix(0.2, 0.13, alerta) * brilho) * pulso;
      // Atrás do vidro: as trilhas andam menos que a superfície quando a cabeça vira.
      vec2 dentro = vVisor.xy - vec2(olhar.y, -olhar.x) * 0.16;
      float miolo = smoothstep(1.0, 0.6, length(vVisor.xy * vec2(1.05, 0.95)));
      float luzPerto = 0.5 + 1.4 * exp(-d * 4.0);
      cor += acento * trilhas(dentro) * miolo * luzPerto * mix(0.11, 0.085, alerta) * (1.0 - nucleo);
      // Dois arcos de reflexo da sala, bem fracos, na metade de baixo.
      float arco = length(vVisor.xy * vec2(0.8, 1.0) - vec2(0.05, 0.55));
      cor += AZUL * (smoothstep(0.012, 0.0, abs(arco - 1.12)) + 0.6 * smoothstep(0.008, 0.0, abs(arco - 1.17))) * 0.05 * miolo;
      // O fundo do visor clareia de leve embaixo da linha.
      cor += acento * 0.004 * smoothstep(0.9, -0.6, vVisor.y);
    }
    cor += acento * luz * 1.5 * pulso;

    // Some no escuro na base.
    float some = smoothstep(-0.88, -0.46, vObjeto.y + 0.1 * (1.0 - abs(vObjeto.x)));
    cor = 1.0 - exp(-max(vec3(0.0), cor - 0.0015) * 1.5);
    gl_FragColor = vec4(cor, some);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= some;
  }
`;

const VERTICE_HALO = /* glsl */ `
  attribute vec3 canto;
  attribute float giro;
  ${GIRAR}
  varying vec2 vCanto;
  varying float vFrente;
  void main() {
    vCanto = canto.xy;
    vec3 p = virar(position - eixo, olhar * giro) + eixo;
    // Some quando a orelha passa para trás da cabeça.
    vFrente = smoothstep(-0.42, 0.02, p.z);
    vec4 m = modelViewMatrix * vec4(p, 1.0);
    m.xy += canto.xy * canto.z;
    m.z += 0.2;
    gl_Position = projectionMatrix * m;
  }
`;

const FRAGMENTO_HALO = /* glsl */ `
  uniform float alerta, pulso;
  uniform vec3 ciano, aviso;
  varying vec2 vCanto;
  varying float vFrente;
  void main() {
    float d = length(vCanto);
    float a = pow(max(0.0, 1.0 - d), 3.4) * 0.3 * pulso * vFrente;
    gl_FragColor = vec4(mix(ciano, aviso, alerta) * a, a * 0.5);
    #include <colorspace_fragment>
  }
`;

const YAW = 0.78;
const PITCH = 0.3;
const DISTANCIA = 6.6;
/** Sem mouse por este tempo, a cena cai para 30 quadros e volta a olhar para a frente. */
const OCIOSO_MS = 2000;

export async function criarCena(alvo: HTMLElement, o: OpcoesDaCena): Promise<Cena | null> {
  let renderer: WebGLRenderer;
  try {
    // Sonda antes: o three escreve um erro no console quando não há WebGL.
    const sonda = document.createElement("canvas").getContext("webgl2");
    if (!sonda) return null;
    sonda.getExtension("WEBGL_lose_context")?.loseContext();
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return null;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.display = "block";

  const uniforms = {
    alerta: { value: o.estado === "alerta" ? 1 : 0 },
    respiro: { value: 0 },
    pulso: { value: 1 },
    abertura: { value: 1 },
    olhar: { value: new Vector2() },
    mira: { value: new Vector2() },
    eixo: { value: new Vector3() },
    ciano: { value: new Color("#38c6f4") },
    aviso: { value: new Color("#ff4a36") },
  };
  const material = new ShaderMaterial({ vertexShader: VERTICE, fragmentShader: FRAGMENTO, uniforms, transparent: true, premultipliedAlpha: true });
  const materialHalo = new ShaderMaterial({
    vertexShader: VERTICE_HALO,
    fragmentShader: FRAGMENTO_HALO,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
  });
  const geometria = new BufferGeometry();
  const geometriaHalo = new BufferGeometry();
  const liberar = () => {
    geometria.dispose();
    geometriaHalo.dispose();
    material.dispose();
    materialHalo.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  try {
    const figura = await o.fonte(o.detalhe);
    geometria.setAttribute("position", new BufferAttribute(figura.posicoes, 3));
    geometria.setAttribute("normal", new BufferAttribute(figura.normais, 3));
    geometria.setAttribute("giro", new BufferAttribute(figura.giro, 1));
    geometria.setAttribute("acabamento", new BufferAttribute(figura.acabamento, 4));
    geometria.setAttribute("visor", new BufferAttribute(figura.visor, 3));
    geometria.setIndex(new BufferAttribute(figura.indices, 1));
    uniforms.eixo.value.set(...figura.eixo);
    const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const h = figura.halos;
    geometriaHalo.setAttribute("position", new BufferAttribute(Float32Array.from(h.flatMap((x) => cantos.flatMap(() => x.centro))), 3));
    geometriaHalo.setAttribute("canto", new BufferAttribute(Float32Array.from(h.flatMap((x) => cantos.flatMap((c) => [...c, x.raio]))), 3));
    geometriaHalo.setAttribute("giro", new BufferAttribute(Float32Array.from(h.flatMap((x) => cantos.map(() => x.giro))), 1));
    geometriaHalo.setIndex(h.flatMap((_, k) => [0, 1, 2, 0, 2, 3].map((i) => i + k * 4)));
  } catch (erro) {
    liberar();
    throw erro;
  }

  const cena = new Scene();
  const robo = new Mesh(geometria, material);
  const halos = new Mesh(geometriaHalo, materialHalo);
  robo.frustumCulled = halos.frustumCulled = false;
  halos.renderOrder = 1;
  cena.add(robo, halos);
  const camera = new PerspectiveCamera(20, 1, 0.1, 30);
  alvo.appendChild(canvas);

  let parada = o.parada;
  let pausada = false;
  let descartada = false;
  let quadro = 0;
  let ultimo = 0;
  let tempo = 0;
  let mexeuEm = -Infinity;
  let alvoAlerta = uniforms.alerta.value;
  let ox = 0;
  let oy = 0;

  const desenhar = () => renderer.render(cena, camera);

  const passo = (agora: number) => {
    quadro = requestAnimationFrame(passo);
    const ocioso = agora - mexeuEm > OCIOSO_MS;
    const fps = ocioso ? Math.min(30, o.fps) : o.fps;
    const dt = agora - ultimo;
    if (dt < 1000 / fps - 2) return;
    ultimo = agora;
    const s = Math.min(dt, 100) / 1000;
    tempo += s;
    // 600 ms de uma ponta à outra.
    const falta = alvoAlerta - uniforms.alerta.value;
    uniforms.alerta.value += Math.sign(falta) * Math.min(Math.abs(falta), s / 0.6);
    const alerta = uniforms.alerta.value;
    uniforms.respiro.value = Math.sin(tempo * 1.2);
    uniforms.pulso.value = 0.92 + 0.08 * Math.sin(tempo * 1.2) + alerta * 0.12 * Math.sin(tempo * 4.2);
    // Parado, a cabeça passeia bem devagar em volta da frente.
    const x = ocioso ? Math.sin(tempo * 0.3) * 0.3 : ox;
    const y = ocioso ? Math.sin(tempo * 0.23) * 0.12 : oy;
    // O olhar chega antes; a cabeça vem atrás, com mais peso.
    const k = 1 - Math.exp(-s * (ocioso ? 1.4 : 5));
    const km = 1 - Math.exp(-s * (ocioso ? 2 : 10));
    const { olhar, mira } = uniforms;
    olhar.value.x += (-y * PITCH - olhar.value.x) * k;
    olhar.value.y += (x * YAW - olhar.value.y) * k;
    mira.value.x += (x * 0.13 - mira.value.x) * km;
    mira.value.y += (y * 0.12 - mira.value.y) * km;
    const pisca = tempo % 6.1;
    uniforms.abertura.value = pisca > 5.9 ? Math.max(0.12, Math.abs(pisca - 6) / 0.1) : 1;
    desenhar();
  };

  const rodar = () => {
    cancelAnimationFrame(quadro);
    if (descartada || pausada) return;
    if (parada) {
      uniforms.alerta.value = alvoAlerta;
      uniforms.respiro.value = 0;
      uniforms.pulso.value = uniforms.abertura.value = 1;
      uniforms.mira.value.set(-0.06, 0);
      uniforms.olhar.value.set(0.02, -0.24);
      desenhar();
    } else {
      ultimo = performance.now();
      quadro = requestAnimationFrame(passo);
    }
  };

  const aoPerder = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(quadro);
    if (!descartada) o.aoPerder?.();
  };
  canvas.addEventListener("webglcontextlost", aoPerder);

  const redimensionar = (largura: number, altura: number) => {
    if (descartada || largura < 1 || altura < 1) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.dprMax));
    renderer.setSize(largura, altura);
    camera.aspect = largura / altura;
    // Numa área estreita, afasta a câmera para os ombros caberem. Com o anel em
    // volta, a cabeça fica a 47% da altura: é ali o centro dele.
    const alturaDoOlhar = o.deBusto ? 0.08 : 0.297;
    camera.position.set(0, alturaDoOlhar + 0.07, DISTANCIA * (o.deBusto ? 0.93 : 1) * Math.max(1, 1 / camera.aspect));
    camera.lookAt(0, alturaDoOlhar, 0);
    camera.updateProjectionMatrix();
    // Mudar o tamanho apaga o canvas: sem animação rodando, é preciso redesenhar.
    if (parada || pausada) desenhar();
  };
  redimensionar(alvo.clientWidth, alvo.clientHeight);
  rodar();

  return {
    estado(e) {
      alvoAlerta = e === "alerta" ? 1 : 0;
      if (parada) rodar();
    },
    olhar(x, y) {
      ox = Math.max(-1, Math.min(1, x));
      oy = Math.max(-1, Math.min(1, y));
      mexeuEm = performance.now();
    },
    pausar() {
      pausada = true;
      cancelAnimationFrame(quadro);
    },
    retomar() {
      if (!pausada) return;
      pausada = false;
      rodar();
    },
    redimensionar,
    parar(p) {
      if (p === parada) return;
      parada = p;
      rodar();
    },
    descartar() {
      if (descartada) return;
      descartada = true;
      cancelAnimationFrame(quadro);
      canvas.removeEventListener("webglcontextlost", aoPerder);
      liberar();
      canvas.remove();
    },
  };
}
