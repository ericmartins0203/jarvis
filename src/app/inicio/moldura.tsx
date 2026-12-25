"use client";

import { useEffect, useRef, useState } from "react";
import { ANEL } from "./anel";

// O desenho fixo do painel: moldura, placa do título e linhas de ligação. Enfeite
// puro, sem texto nem número; some no celular.

export function Moldura() {
  return <div aria-hidden className="moldura-geral" />;
}

/** A placa pendurada no alto da moldura. */
export function Placa() {
  return (
    <svg aria-hidden viewBox="0 0 440 60" className="placa-desenho">
      <path d="M0 -3H440V1H404L368 47H72L36 1H0Z" fill="var(--fundo)" />
      <path d="M2 1H36L72 47H368L404 1H438" fill="none" stroke="var(--robo)" strokeWidth="1.5" />
      <path d="M58 1L88 39H352L382 1" fill="none" stroke="var(--linha)" />
      <path d="M150 47H290" stroke="var(--tinta)" strokeWidth="3" />
    </svg>
  );
}

/** Onde as linhas podem chegar no anel, em graus: nos vãos entre os números. */
const CHEGADAS = [48, 80, 112];

/** De cada painel lateral, uma linha até o trilho de fora do anel. `chave` muda quando um painel entra ou sai; `agora`, em graus, é onde está a hora, que elas evitam. */
export function Ligacoes({ chave, agora }: { chave: string; agora: number | null }) {
  const svg = useRef<SVGSVGElement>(null);
  // Perto da hora de agora, a chegada anda um pouco para o lado oposto.
  const chegadas = CHEGADAS.flatMap((g) => [-g, g])
    .map((g) => (agora === null || Math.abs(g - agora) > 14 ? g : g + (agora <= g ? 9 : -9)))
    .join();
  const [linhas, setLinhas] = useState<{ d: string; x: number; y: number }[]>([]);

  useEffect(() => {
    const main = svg.current?.closest("main");
    const quadro = main?.querySelector(".area-anel .quadro");
    if (!main || !quadro) return;
    const lados = [
      { s: -1, paineis: [...main.querySelectorAll(".moldura-tarefas > section")] },
      { s: 1, paineis: [...main.querySelectorAll(".moldura-lado > section")] },
    ];
    const medir = () => {
      const m = main.getBoundingClientRect();
      const q = quadro.getBoundingClientRect();
      const [cx, cy, raio] = [q.left - m.left + q.width * ANEL.cx, q.top - m.top + q.width * ANEL.cy, q.width * ANEL.raio];
      setLinhas(
        lados.flatMap(({ s, paineis }) => {
          const doLado = chegadas.split(",").map(Number).filter((g) => g * s > 0);
          let proxima = 0;
          return paineis.flatMap((painel) => {
            const p = painel.getBoundingClientRect();
            const x = (s < 0 ? p.right : p.left) - m.left;
            const y = p.top - m.top + 44;
            const restam = doLado.slice(proxima).map((g) => {
              const a = (g * Math.PI) / 180;
              return { x: cx + Math.sin(a) * raio, y: cy - Math.cos(a) * raio };
            });
            if (!restam.length) return [];
            const alvo = restam.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
            proxima += restam.indexOf(alvo) + 1;
            // Anda reto e termina a 45 graus, se houver espaço para isso.
            const vao = Math.abs(alvo.x - x);
            const dobra = x - s * Math.max(8, vao - Math.abs(alvo.y - y));
            return [{ d: `M${x} ${y}H${dobra.toFixed(1)}L${alvo.x.toFixed(1)} ${alvo.y.toFixed(1)}`, x: alvo.x, y: alvo.y }];
          });
        }),
      );
    };
    medir();
    const olheiro = new ResizeObserver(medir);
    for (const el of [main, quadro, ...lados.flatMap((l) => l.paineis)]) olheiro.observe(el);
    // Com a página maior que a janela, o anel acompanha a rolagem e as linhas vão junto.
    window.addEventListener("scroll", medir, { passive: true });
    return () => {
      olheiro.disconnect();
      window.removeEventListener("scroll", medir);
    };
  }, [chave, chegadas]);

  return (
    <svg ref={svg} aria-hidden className="ligacoes">
      {linhas.map((l, i) => (
        <g key={i}>
          <path d={l.d} fill="none" stroke="var(--robo)" strokeOpacity=".5" strokeWidth="1.25" />
          <circle cx={l.x} cy={l.y} r="3" fill="var(--robo)" />
        </g>
      ))}
    </svg>
  );
}
