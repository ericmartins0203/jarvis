"use client";

import { useEffect, useRef, useState } from "react";
import { angulo, type Grupo, type Marca } from "@/lib/inicio/anel";
import { horaDosMinutos } from "@/lib/tarefas/datas";

/** Centro e raio no quadro de 600 × 600. O centro é o da cabeça do robô. */
const LADO = 600;
const CX = 300;
const CY = 284;
const R = 232;
/** O trilho de fora: é nele que chegam as linhas dos painéis. */
const R_FORA = R + 31;
const R_DENTRO = R - 53;
export const ANEL = { cx: CX / LADO, cy: CY / LADO, raio: R_FORA / LADO };

const raioDe = (m: Marca) => (m.tipo === "evento" ? R + 8 + m.faixa * 8 : R - 15 - m.faixa * 15);

const ponto = (graus: number, r: number): [number, number] => {
  const a = (graus * Math.PI) / 180;
  // Arredonda para o servidor e o navegador escreverem o mesmo número.
  const n = (v: number) => Math.round(v * 100) / 100;
  return [n(CX + Math.sin(a) * r), n(CY - Math.cos(a) * r)];
};
function arco(de: number, ate: number, r: number) {
  const [x0, y0] = ponto(de, r);
  const [x1, y1] = ponto(ate, r);
  return `M${x0} ${y0}A${r} ${r} 0 ${ate - de > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}
/** Onde a marca começa e acaba. O arco nunca fica mais curto do que o olho alcança. */
const pontas = (m: Marca): [number, number] => {
  const de = angulo(m.inicio);
  return [de, m.tipo === "evento" ? Math.max(angulo(m.fim), de + 1.6) : de];
};

const COR = { feita: "var(--grafite)", passou: "var(--ambar)", agora: "var(--tinta)", vem: "var(--robo)" };

function descrever(m: Marca) {
  const situacao =
    m.estado === "feita" ? ", feita" : m.estado === "agora" ? ", agora" : m.estado === "passou" ? (m.tipo === "tarefa" ? ", passou do horário" : ", já foi") : "";
  return { tipo: m.tipo === "evento" ? "Compromisso" : "Tarefa", quando: `${m.horario}${situacao}` };
}

type Item = Marca | Grupo;

/** Distância de um ponto do quadro até o desenho da marca. */
function distancia(item: Item, x: number, y: number) {
  if (item.tipo === "mais") {
    const [px, py] = ponto(angulo(item.inicio), R_DENTRO);
    return Math.max(0, Math.hypot(x - px, y - py) - 8);
  }
  const r = raioDe(item);
  const [de, ate] = pontas(item);
  const a = (Math.atan2(x - CX, CY - y) * 180) / Math.PI;
  if (item.tipo === "evento" && a >= de && a <= ate) return Math.abs(Math.hypot(x - CX, y - CY) - r);
  return Math.min(...[de, ate].map((g) => Math.hypot(x - ponto(g, r)[0], y - ponto(g, r)[1])));
}

interface Lista {
  marcas: Marca[];
  /** Onde a lista aparece, em graus. */
  em: number;
  /** De onde veio o foco, para devolver ao fechar. */
  origem?: string;
}

interface Props {
  marcas: Marca[];
  grupos: Grupo[];
  /** Minutos desde a meia-noite; null antes de montar. */
  agora: number | null;
  aoAbrir: (idDaTarefa: string) => void;
}

/**
 * O dia num mostrador de 24 h: arco cheio é compromisso, losango é tarefa com
 * horário (com um traço do tamanho da estimativa). O ponteiro é a hora de agora.
 * O mouse pega a marca mais próxima; o toque, quando há várias sob o dedo, abre
 * uma lista. O que não coube nas faixas fica no "+N", que abre a mesma lista.
 */
export function AnelDoDia({ marcas, grupos, agora, aoAbrir }: Props) {
  const [foco, setFoco] = useState<string | null>(null);
  const [lista, setLista] = useState<Lista | null>(null);
  const quadro = useRef<HTMLDivElement>(null);
  const itens: Item[] = [...marcas, ...grupos];
  const mostrada = lista ? undefined : marcas.find((m) => m.id === foco);
  const aqui = agora === null ? null : angulo(agora);
  const total = marcas.length + grupos.reduce((s, g) => s + g.marcas.length, 0);

  /** As marcas perto do ponteiro, da mais próxima para a mais distante. `folga` em px. */
  const perto = (e: React.MouseEvent<SVGSVGElement>, folga: number) => {
    const c = e.currentTarget.getBoundingClientRect();
    const escala = LADO / c.width;
    const [x, y] = [(e.clientX - c.left) * escala, (e.clientY - c.top) * escala];
    return itens
      .map((item) => ({ item, d: distancia(item, x, y) / escala }))
      .filter((p) => p.d <= folga)
      .sort((a, b) => a.d - b.d)
      .map((p) => p.item);
  };
  const abrir = (item: Item, teclado = false) => {
    if (item.tipo === "mais") setLista({ marcas: item.marcas, em: angulo(item.inicio), origem: teclado ? item.id : undefined });
    else if (item.tipo === "tarefa") aoAbrir(item.id.slice(2));
    else setFoco(item.id);
  };
  const aoClicar = (e: React.MouseEvent<SVGSVGElement>) => {
    const toque = (e.nativeEvent as PointerEvent).pointerType === "touch";
    const achadas = perto(e, toque ? 22 : 12);
    if (!achadas.length) return setFoco(null);
    if (!toque || achadas.length === 1) return abrir(achadas[0]);
    const juntas = achadas.flatMap((i) => (i.tipo === "mais" ? i.marcas : [i])).sort((a, b) => a.inicio - b.inicio);
    setLista({ marcas: juntas, em: angulo(achadas[0].inicio) });
  };
  const fechar = (devolver: boolean) => {
    if (devolver && lista?.origem) quadro.current?.querySelector<SVGGElement>(`[data-marca="${CSS.escape(lista.origem)}"]`)?.focus();
    setLista(null);
  };
  const doTeclado = (item: Item) => ({
    "data-marca": item.id,
    tabIndex: 0,
    className: `anel-marca ${foco === item.id ? "acesa" : ""}`,
    onFocus: () => setFoco(item.id),
    onBlur: () => setFoco((f) => (f === item.id ? null : f)),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (item.tipo === "evento" || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      abrir(item, true);
    },
  });

  return (
    <div ref={quadro} className="relative aspect-square w-full">
      <svg
        viewBox={`0 0 ${LADO} ${LADO}`}
        className={`size-full overflow-visible ${foco && !foco.startsWith("e-") ? "cursor-pointer" : ""}`}
        role="group"
        aria-label={`O dia em 24 horas${agora === null ? "" : `, agora ${horaDosMinutos(agora)}`}. ${total ? "" : "Nada com horário marcado hoje."}`}
        onPointerMove={(e) => e.pointerType === "mouse" && setFoco(perto(e, 12)[0]?.id ?? null)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setFoco(null)}
        onClick={aoClicar}
      >
        {/* Trilhos e horas */}
        <g fill="none" stroke="var(--linha)" aria-hidden>
          <path d={arco(angulo(0), angulo(1440), (R + R_DENTRO) / 2)} strokeWidth={R - R_DENTRO} opacity=".2" />
          <path d={arco(angulo(0), angulo(1440), R_FORA)} strokeWidth="1" />
          <path d={arco(angulo(0), angulo(1440), R)} strokeWidth="1.5" />
          <path d={arco(angulo(0), angulo(1440), R_DENTRO)} strokeWidth="1" opacity=".7" />
          {aqui !== null && agora! > 4 && <path d={arco(angulo(0), aqui, R)} stroke="var(--robo)" strokeWidth="2.5" opacity=".75" />}
        </g>
        <g aria-hidden>
          {Array.from({ length: 25 }, (_, h) => {
            const a = angulo(h * 60);
            const cheia = h % 3 === 0;
            const [x0, y0] = ponto(a, R - (cheia ? 9 : 5));
            const [x1, y1] = ponto(a, R);
            const [tx, ty] = ponto(a, R + 48);
            return (
              <g key={h}>
                <path d={`M${x0} ${y0}L${x1} ${y1}`} stroke={cheia ? "var(--grafite)" : "var(--linha)"} strokeWidth={cheia ? 2 : 1.5} />
                {cheia && !(agora !== null && Math.abs(agora - h * 60) < 80) && (
                  <text x={tx} y={ty} className="anel-hora" textAnchor="middle" dominantBaseline="central">
                    {String(h).padStart(2, "0")}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Agora: o ponteiro, e a hora no lugar do número mais próximo */}
        {aqui !== null && (
          <g aria-hidden>
            <text x={ponto(aqui, R + 52)[0]} y={ponto(aqui, R + 52)[1]} className="anel-hora anel-agora" textAnchor="middle" dominantBaseline="central">
              {horaDosMinutos(agora!)}
            </text>
            <g transform={`rotate(${aqui} ${CX} ${CY})`}>
              <path d={`M${CX} ${CY - R_DENTRO}V${CY - R_FORA}`} stroke="var(--tinta)" strokeWidth="2" />
              <path d={`M${CX - 7} ${CY - R_DENTRO + 9}h14l-7 -12z`} fill="var(--tinta)" />
            </g>
          </g>
        )}

        {/* Compromissos por fora, tarefas por dentro */}
        {marcas.map((m) => {
          const { tipo, quando } = descrever(m);
          const cor = COR[m.estado];
          const r = raioDe(m);
          const [de, ate] = pontas(m);
          const [x, y] = ponto(de, r);
          const passado = m.estado === "passou";
          return (
            <g key={m.id} role={m.tipo === "evento" ? "img" : "button"} aria-label={`${tipo}: ${m.titulo}, ${quando}`} {...doTeclado(m)}>
              {m.tipo === "evento" ? (
                <path d={arco(de, ate, r)} fill="none" stroke={passado ? "var(--grafite)" : cor} strokeWidth="6" opacity={passado ? 0.7 : 1} className="anel-traco" />
              ) : (
                <>
                  {m.fim > m.inicio && <path d={arco(de, angulo(m.fim), r)} fill="none" stroke={cor} strokeWidth="2.5" opacity=".7" />}
                  <path d={`M${x} ${y - 8}L${x + 8} ${y}L${x} ${y + 8}L${x - 8} ${y}Z`} fill={m.estado === "feita" ? "var(--fundo)" : cor} stroke={m.estado === "feita" ? cor : "var(--fundo)"} strokeWidth="2" className="anel-traco" />
                </>
              )}
            </g>
          );
        })}
        {grupos.map((g) => {
          const [x, y] = ponto(angulo(g.inicio), R_DENTRO);
          return (
            <g key={g.id} role="button" aria-label={`Mais ${g.marcas.length} perto das ${horaDosMinutos(g.inicio)}: ver a lista`} {...doTeclado(g)}>
              <rect x={x - 17} y={y - 12} width="34" height="24" fill="var(--superficie)" stroke="var(--robo)" strokeWidth="1.5" className="anel-traco" />
              <text x={x} y={y} aria-hidden className="anel-mais" textAnchor="middle" dominantBaseline="central">
                +{g.marcas.length}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Sem o robô no meio, a hora ocupa o lugar dele. */}
      <p aria-hidden className="anel-centro">
        <span className="block text-[2.5rem] leading-none font-bold">{agora === null ? "--:--" : horaDosMinutos(agora)}</span>
        <span className="mt-1.5 block text-[0.8125rem] text-grafite">{total || "nada"} com horário hoje</span>
      </p>

      {mostrada && (
        <div aria-hidden className="anel-etiqueta pointer-events-none" style={lugar((pontas(mostrada)[0] + pontas(mostrada)[1]) / 2)}>
          <Descricao marca={mostrada} />
        </div>
      )}
      {lista && (
        <ListaDoAnel
          lista={lista}
          aoFechar={fechar}
          aoAbrir={(m) => {
            setLista(null);
            abrir(m);
          }}
        />
      )}
    </div>
  );
}

/** Logo para dentro do anel, sem sair pelos lados. */
function lugar(graus: number): React.CSSProperties {
  const [x, y] = ponto(graus, R_DENTRO - 12);
  return { left: `clamp(7.75rem, ${(x / LADO) * 100}%, calc(100% - 7.75rem))`, top: `${(y / LADO) * 100}%` };
}

function Descricao({ marca }: { marca: Marca }) {
  const { tipo, quando } = descrever(marca);
  return (
    <>
      <span className="line-clamp-3 font-semibold wrap-anywhere">{marca.titulo}</span>
      <span className={`block text-[0.8125rem] ${marca.estado === "passou" && marca.tipo === "tarefa" ? "text-ambar" : "text-grafite"}`}>
        {tipo} · {quando}
      </span>
    </>
  );
}

function ListaDoAnel({ lista, aoFechar, aoAbrir }: { lista: Lista; aoFechar: (devolverFoco: boolean) => void; aoAbrir: (m: Marca) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    caixa.current?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) fechar.current(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, []);
  return (
    <div
      ref={caixa}
      role="dialog"
      aria-label="No mesmo horário"
      tabIndex={-1}
      className="anel-etiqueta max-h-64 w-60 overflow-y-auto"
      style={lugar(lista.em)}
      onKeyDown={(e) => e.key === "Escape" && aoFechar(true)}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) aoFechar(false);
      }}
    >
      <ul className="-my-1 divide-y divide-linha">
        {lista.marcas.map((m) => (
          <li key={m.id}>
            {m.tipo === "tarefa" ? (
              <button type="button" onClick={() => aoAbrir(m)} className="block min-h-10 w-full py-1.5 text-left hover:underline hover:underline-offset-[3px]">
                <Descricao marca={m} />
              </button>
            ) : (
              <div className="py-1.5">
                <Descricao marca={m} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** O que cada forma quer dizer. */
export function LegendaDoAnel({ passou }: { passou: boolean }) {
  const losango = (cor: string) => (
    <svg aria-hidden viewBox="0 0 18 10" className="h-2.5 w-[1.125rem]">
      <path d="M5 5h13" stroke={cor} strokeWidth="2" />
      <path d="M5 0l5 5-5 5-5-5z" fill={cor} />
    </svg>
  );
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 text-[0.75rem] whitespace-nowrap text-grafite">
      <li className="flex items-center gap-1.5">
        <svg aria-hidden viewBox="0 0 18 10" className="h-2.5 w-[1.125rem]"><path d="M0 5h18" stroke="var(--robo)" strokeWidth="5" /></svg>
        compromisso
      </li>
      <li className="flex items-center gap-1.5">{losango("var(--robo)")}tarefa</li>
      {passou && <li className="flex items-center gap-1.5">{losango("var(--ambar)")}passou do horário</li>}
    </ul>
  );
}
