"use client";

import { useState } from "react";
import { angulo, type Marca } from "@/lib/inicio/anel";
import { horaDosMinutos } from "@/lib/tarefas/datas";

/** Centro e raio no quadro de 600 × 600. O centro é o da cabeça do robô. */
const CX = 300;
const CY = 270;
const R = 226;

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

const COR: Record<Marca["estado"], string> = {
  feita: "var(--grafite)",
  passou: "var(--oxido)",
  agora: "var(--tinta)",
  vem: "var(--robo)",
};

function descrever(m: Marca) {
  const situacao =
    m.estado === "feita" ? ", feita" : m.estado === "agora" ? ", agora" : m.estado === "passou" ? (m.tipo === "tarefa" ? ", passou do horário" : ", já foi") : "";
  return { tipo: m.tipo === "evento" ? "Compromisso" : "Tarefa", quando: `${m.horario}${situacao}` };
}

interface Props {
  marcas: Marca[];
  /** Minutos desde a meia-noite; null antes de montar. */
  agora: number | null;
  aoAbrir: (idDaTarefa: string) => void;
}

/**
 * O dia num mostrador de 24 h: arco cheio é compromisso, losango é tarefa com
 * horário (com um traço do tamanho da estimativa). O ponteiro é a hora de agora.
 */
export function AnelDoDia({ marcas, agora, aoAbrir }: Props) {
  const [foco, setFoco] = useState<string | null>(null);
  const mostrada = marcas.find((m) => m.id === foco);
  const aqui = agora === null ? null : angulo(agora);

  return (
    <div className="relative aspect-square w-full">
      <svg viewBox="0 0 600 600" className="size-full overflow-visible" role="group" aria-label={`O dia em 24 horas${agora === null ? "" : `, agora ${horaDosMinutos(agora)}`}. ${marcas.length ? "" : "Nada com horário marcado hoje."}`}>
        {/* Trilhos e horas */}
        <g fill="none" stroke="var(--linha)" aria-hidden>
          <path d={arco(angulo(0), angulo(1440), R - 17)} strokeWidth="34" opacity=".22" />
          <path d={arco(angulo(0), angulo(1440), R)} strokeWidth="1.5" />
          <path d={arco(angulo(0), angulo(1440), R - 34)} strokeWidth="1" opacity=".6" />
          {aqui !== null && agora! > 4 && <path d={arco(angulo(0), aqui, R)} stroke="var(--robo)" strokeWidth="2.5" opacity=".75" />}
        </g>
        <g aria-hidden>
          {Array.from({ length: 25 }, (_, h) => {
            const a = angulo(h * 60);
            const cheia = h % 3 === 0;
            const [x0, y0] = ponto(a, R - (cheia ? 9 : 5));
            const [x1, y1] = ponto(a, R);
            const [tx, ty] = ponto(a, R + 40);
            return (
              <g key={h}>
                <path d={`M${x0} ${y0}L${x1} ${y1}`} stroke={cheia ? "var(--grafite)" : "var(--linha)"} strokeWidth={cheia ? 2 : 1.5} />
                {cheia && !(agora !== null && Math.abs(agora - h * 60) < 75) && (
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
          <text aria-hidden x={ponto(aqui, R + 48)[0]} y={ponto(aqui, R + 48)[1]} className="anel-hora anel-agora" textAnchor="middle" dominantBaseline="central">
            {horaDosMinutos(agora!)}
          </text>
        )}
        {aqui !== null && (
          <g aria-hidden transform={`rotate(${aqui} ${CX} ${CY})`}>
            <path d={`M${CX} ${CY - R + 40}V${CY - R - 6}`} stroke="var(--tinta)" strokeWidth="2" />
            <path d={`M${CX - 7} ${CY - R + 48}h14l-7 -11z`} fill="var(--tinta)" />
          </g>
        )}

        {/* Compromissos por fora, tarefas por dentro */}
        {marcas.map((m) => {
          const { tipo, quando } = descrever(m);
          const cor = COR[m.estado];
          const de = angulo(m.inicio);
          const evento = m.tipo === "evento";
          // O arco nunca fica mais curto que o olho alcança.
          const ate = Math.max(angulo(m.fim), de + (evento ? 1.6 : 0));
          const r = evento ? R + 12 + m.faixa * 11 : R - 18 - m.faixa * 17;
          const [x, y] = ponto(de, r);
          const [mx, my] = ponto(evento ? (de + ate) / 2 : de, r);
          return (
            <g
              key={m.id}
              role={evento ? "img" : "button"}
              tabIndex={0}
              aria-label={`${tipo}: ${m.titulo}, ${quando}`}
              className={`anel-marca ${evento ? "" : "cursor-pointer"} ${foco === m.id ? "acesa" : ""}`}
              onPointerEnter={() => setFoco(m.id)}
              onPointerLeave={() => setFoco((f) => (f === m.id ? null : f))}
              onFocus={() => setFoco(m.id)}
              onBlur={() => setFoco((f) => (f === m.id ? null : f))}
              onClick={() => (evento ? setFoco(m.id) : aoAbrir(m.id.slice(2)))}
              onKeyDown={(e) => {
                if (evento || (e.key !== "Enter" && e.key !== " ")) return;
                e.preventDefault();
                aoAbrir(m.id.slice(2));
              }}
            >
              {/* A área de toque, maior que o desenho. */}
              {evento ? <path d={arco(de, ate, r + 4)} fill="none" stroke="transparent" strokeWidth="30" strokeLinecap="round" /> : null}
              <circle cx={mx} cy={my} r="17" fill="transparent" className="anel-toque" />
              {evento ? (
                <path d={arco(de, ate, r)} fill="none" stroke={m.estado === "passou" ? "var(--grafite)" : cor} strokeWidth="9" opacity={m.estado === "passou" ? 0.7 : 1} className="anel-traco" />
              ) : (
                <>
                  {m.fim > m.inicio && <path d={arco(de, ate, r)} fill="none" stroke={cor} strokeWidth="2.5" opacity=".7" />}
                  <path d={`M${x} ${y - 8.5}L${x + 8.5} ${y}L${x} ${y + 8.5}L${x - 8.5} ${y}Z`} fill={m.estado === "feita" ? "var(--fundo)" : cor} stroke={m.estado === "feita" ? cor : "var(--fundo)"} strokeWidth="2" className="anel-traco" />
                </>
              )}
            </g>
          );
        })}
      </svg>

      {/* Sem o robô no meio, a hora ocupa o lugar dele. */}
      <p aria-hidden className="anel-centro">
        <span className="block text-[2.5rem] leading-none font-bold">{agora === null ? "--:--" : horaDosMinutos(agora)}</span>
        <span className="mt-1.5 block text-[0.8125rem] text-grafite">{marcas.length || "nada"} com horário hoje</span>
      </p>

      {mostrada && <Etiqueta marca={mostrada} />}
    </div>
  );
}

function Etiqueta({ marca }: { marca: Marca }) {
  const [x, y] = ponto(angulo((marca.inicio + (marca.tipo === "evento" ? marca.fim : marca.inicio)) / 2), R - 40);
  const { tipo, quando } = descrever(marca);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 w-max max-w-[15rem] -translate-x-1/2 border border-robo/60 bg-fundo/95 px-3 py-2 text-[0.875rem] leading-snug"
      style={{ left: `${Math.max(24, Math.min(76, x / 6))}%`, top: `${y / 6}%` }}
    >
      <span className="block font-semibold">{marca.titulo}</span>
      <span className={`block text-[0.8125rem] ${marca.estado === "passou" && marca.tipo === "tarefa" ? "text-oxido" : "text-grafite"}`}>
        {tipo} · {quando}
      </span>
    </div>
  );
}

/** O que cada forma quer dizer. */
export function LegendaDoAnel() {
  return (
    <ul className="flex gap-4 text-[0.75rem] text-grafite">
      <li className="flex items-center gap-1.5">
        <svg aria-hidden viewBox="0 0 18 10" className="h-2.5 w-[1.125rem]"><path d="M0 5h18" stroke="var(--robo)" strokeWidth="6" /></svg>
        compromisso
      </li>
      <li className="flex items-center gap-1.5">
        <svg aria-hidden viewBox="0 0 18 10" className="h-2.5 w-[1.125rem]"><path d="M5 5h13" stroke="var(--robo)" strokeWidth="2" /><path d="M5 0l5 5-5 5-5-5z" fill="var(--robo)" /></svg>
        tarefa
      </li>
    </ul>
  );
}
