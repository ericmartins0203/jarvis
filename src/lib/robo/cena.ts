// A cena em three.js: uma nuvem de pontos, uma chamada de desenho. Só roda no
// navegador e é carregada depois da página (veja src/app/inicio/robo.tsx).

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  MaxEquation,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { GRUPO, type EstadoDoRobo, type FonteDePontos } from "./tipos";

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
  fonte: FonteDePontos;
  pontos: number;
  dprMax: number;
  /** Teto de quadros por segundo com o mouse em movimento. */
  fps: number;
  parada: boolean;
  estado?: EstadoDoRobo;
  /** O navegador tirou o WebGL da página. */
  aoPerder?: () => void;
}

const VERTICE = /* glsl */ `
  attribute float grupo, giro;
  uniform float tempo, alerta, tamanho, temNormais, temOlhos, centroDosOlhos, piscar;
  uniform vec2 olhos, olhar;
  uniform vec3 corpo, claro, olho, aviso;
  varying vec3 vCor;
  varying float vAlfa;

  // Vira o ponto (ou a normal) para onde a cabeça olha.
  vec3 virar(vec3 v, vec2 a) {
    vec2 s = sin(a), c = cos(a);
    v = vec3(v.x, c.x * v.y - s.x * v.z, s.x * v.y + c.x * v.z);
    return vec3(c.y * v.x + s.y * v.z, v.y, c.y * v.z - s.y * v.x);
  }

  void main() {
    vec3 p = position;
    float ehOlho = step(0.5, grupo) * step(grupo, 1.5);
    float ehAntena = step(1.5, grupo) * step(grupo, 2.5);
    float ehContorno = step(2.5, grupo);

    // Respira de leve; em alerta, as linhas tremem na horizontal.
    p *= 1.0 + 0.006 * sin(tempo * 1.1);
    p.x += alerta * 0.006 * sin(p.y * 70.0 + tempo * 9.0) * step(0.2, sin(p.y * 9.0 - tempo * 2.2));
    // Os olhos correm um pouco à frente da cabeça e piscam juntos.
    p.xy += ehOlho * olhos;
    float centro = centroDosOlhos + olhos.y;
    p.y = mix(p.y, centro + (p.y - centro) * piscar, ehOlho);
    float altura = p.y;
    // O eixo fica na altura do pescoço, para a cabeça não sair do lugar.
    const vec3 PESCOCO = vec3(0.0, -0.2, 0.0);
    p = virar(p - PESCOCO, olhar * giro) + PESCOCO;

    vec4 v = modelViewMatrix * vec4(p, 1.0);
    vec3 n = normalMatrix * virar(normal, olhar * giro);
    vec3 paraCamera = normalize(-v.xyz);
    float deFrente = mix(1.0, dot(n, paraCamera), temNormais);
    float chave = mix(0.7, max(0.0, dot(n, normalize(vec3(-0.5, 0.75, 0.6)))), temNormais);
    float borda = temNormais * pow(1.0 - clamp(deFrente, 0.0, 1.0), 2.5);
    float visivel = smoothstep(-0.02, 0.16, deFrente);

    float luz = 0.2 + 1.0 * chave * chave + 0.45 * borda;
    vCor = mix(corpo, claro, clamp(luz * 0.9 + ehContorno * 0.25, 0.0, 1.0));
    vAlfa = visivel * clamp(luz + ehContorno * 0.22, 0.0, 1.0);

    // O busto se desfaz na base, em vez de terminar num corte.
    vAlfa *= smoothstep(-1.04, -0.62, altura);

    float brilho = max(ehOlho, ehAntena);
    vCor = mix(vCor, mix(olho, aviso, alerta), brilho);
    float pulso = 0.85 + 0.15 * sin(tempo * mix(1.1, 4.0, alerta));
    vAlfa = mix(vAlfa, visivel * pulso, brilho);
    // Sem olhos na figura, quem avisa é o corpo.
    vCor = mix(vCor, aviso, alerta * (1.0 - temOlhos) * 0.6);

    // Uma faixa de leitura desce devagar pelo corpo.
    float faixa = fract(tempo * 0.09) * 3.4 - 1.7;
    vAlfa *= 1.0 + (1.0 - brilho) * 0.5 * smoothstep(0.1, 0.0, abs(altura + faixa));

    gl_Position = projectionMatrix * v;
    gl_PointSize = tamanho * (1.0 + brilho * 0.35) / -v.z;
  }
`;

const FRAGMENTO = /* glsl */ `
  varying vec3 vCor;
  varying float vAlfa;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.18, d) * vAlfa;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vCor, a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= a;
  }
`;

const YAW = 0.45;
const PITCH = 0.25;
/** Sem mouse por este tempo, a cena cai para 30 quadros e volta a olhar para a frente. */
const OCIOSO_MS = 2000;

export async function criarCena(alvo: HTMLElement, o: OpcoesDaCena): Promise<Cena | null> {
  let renderer: WebGLRenderer;
  try {
    // Sonda antes: o three escreve um erro no console quando não há WebGL.
    const sonda = document.createElement("canvas").getContext("webgl2");
    if (!sonda) return null;
    sonda.getExtension("WEBGL_lose_context")?.loseContext();
    renderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    return null;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.display = "block";
  const geometria = new BufferGeometry();
  const material = new ShaderMaterial({
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    // Fica o ponto mais claro, em vez de somar: onde eles se amontoam, a cor não estoura em branco.
    blending: CustomBlending,
    blendEquation: MaxEquation,
    premultipliedAlpha: true,
    uniforms: {
      tempo: { value: 0 },
      alerta: { value: o.estado === "alerta" ? 1 : 0 },
      tamanho: { value: 1 },
      temNormais: { value: 0 },
      temOlhos: { value: 0 },
      centroDosOlhos: { value: 0 },
      olhar: { value: [0, 0] },
      piscar: { value: 1 },
      olhos: { value: [0, 0] },
      corpo: { value: new Color("#2f6fae") },
      claro: { value: new Color("#b4dcff") },
      olho: { value: new Color("#a2dbff") },
      aviso: { value: new Color("#f0705c") },
    },
  });

  let quantos = o.pontos;
  try {
    const nuvem = await o.fonte(o.pontos);
    geometria.setAttribute("position", new BufferAttribute(nuvem.posicoes, 3));
    geometria.setAttribute("normal", new BufferAttribute(nuvem.normais ?? new Float32Array(nuvem.posicoes.length), 3));
    geometria.setAttribute("grupo", new BufferAttribute(Float32Array.from(nuvem.grupos), 1));
    quantos = Math.max(1, nuvem.grupos.length);
    geometria.setAttribute("giro", new BufferAttribute(nuvem.giro ?? new Float32Array(quantos).fill(1), 1));
    material.uniforms.temNormais.value = nuvem.normais ? 1 : 0;
    let soma = 0;
    let olhos = 0;
    nuvem.grupos.forEach((g, i) => {
      if (g !== GRUPO.olhos) return;
      soma += nuvem.posicoes[i * 3 + 1];
      olhos++;
    });
    material.uniforms.temOlhos.value = olhos ? 1 : 0;
    material.uniforms.centroDosOlhos.value = olhos ? soma / olhos : 0;
  } catch (erro) {
    geometria.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw erro;
  }

  const cena = new Scene();
  const robo = new Points(geometria, material);
  robo.frustumCulled = false;
  cena.add(robo);
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.06, 4.35);
  alvo.appendChild(canvas);

  const u = material.uniforms;
  let parada = o.parada;
  let pausada = false;
  let descartada = false;
  let quadro = 0;
  let ultimo = 0;
  let mexeuEm = -Infinity;
  let alvoAlerta = u.alerta.value as number;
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
    u.tempo.value += s;
    const t = u.tempo.value as number;
    // 600 ms de uma ponta à outra.
    const falta = alvoAlerta - u.alerta.value;
    u.alerta.value += Math.sign(falta) * Math.min(Math.abs(falta), s / 0.6);
    // Parado, a cabeça passeia bem devagar em volta da frente.
    const x = ocioso ? Math.sin(t * 0.35) * 0.32 : ox;
    const y = ocioso ? Math.sin(t * 0.27) * 0.1 : oy;
    const k = 1 - Math.exp(-s * (ocioso ? 1.5 : 6));
    const olhar = u.olhar.value as number[];
    olhar[0] += (-y * PITCH - olhar[0]) * k;
    olhar[1] += (x * YAW - olhar[1]) * k;
    const olhos = u.olhos.value as number[];
    olhos[0] += (x * 0.05 - olhos[0]) * k;
    olhos[1] += (y * 0.03 - olhos[1]) * k;
    const pisca = t % 5.3;
    u.piscar.value = pisca > 5.12 ? Math.max(0.08, Math.abs(pisca - 5.21) / 0.09) : 1;
    desenhar();
  };

  const rodar = () => {
    cancelAnimationFrame(quadro);
    if (descartada || pausada) return;
    if (parada) {
      u.alerta.value = alvoAlerta;
      u.piscar.value = 1;
      u.olhos.value = [0, 0];
      u.olhar.value = [0.02, -0.28];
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
    const dpr = Math.min(window.devicePixelRatio || 1, o.dprMax);
    renderer.setPixelRatio(dpr);
    renderer.setSize(largura, altura);
    camera.aspect = largura / altura;
    // Numa área estreita, afasta a câmera para os ombros caberem.
    camera.position.z = 4.35 * Math.max(1, 1.02 / camera.aspect);
    camera.updateProjectionMatrix();
    // O tamanho acompanha o espaço entre os pontos, que depende de quantos são.
    u.tamanho.value = Math.max(2.1, altura * 0.0068 * Math.sqrt(9000 / quantos) ** 0.75) * dpr * camera.position.z;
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
      geometria.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
