"use client";

import { useEffect, useRef, useState } from "react";
import { bustoProcedural } from "@/lib/robo/busto";
import type { Cena } from "@/lib/robo/cena";
import type { EstadoDoRobo, FonteDeFigura } from "@/lib/robo/tipos";

/** Abaixo desta largura, menos triângulos: é o robô ao lado da data. */
const LARGURA_PEQUENA = 260;

interface Props {
  estado: EstadoDoRobo;
  /** Para a cena (com o editor aberto, por exemplo). */
  pausado?: boolean;
  /** De onde vem a figura. Um modelo pronto (GLB) pede outra cena: veja tipos.ts. */
  fonte?: FonteDeFigura;
  /** Sem WebGL, ou se a cena falhar: a página fecha o espaço. */
  aoFalhar: () => void;
}

/** O robô. É enfeite com função: o estado também está escrito na página. */
export function Robo({ estado, pausado = false, fonte = bustoProcedural, aoFalhar }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const cena = useRef<Cena | null>(null);
  const [pronta, setPronta] = useState(false);
  const [pequeno, setPequeno] = useState<boolean | null>(null);
  const atual = useRef({ estado, pausado, aoFalhar });
  atual.current = { estado, pausado, aoFalhar };
  const ajustar = useRef(() => {});

  // Cruzar o limite de largura refaz a cena, com outro detalhe e outro enquadramento.
  useEffect(() => {
    const el = alvo.current!;
    const medir = () => setPequeno(el.clientWidth < LARGURA_PEQUENA);
    medir();
    const largura = new ResizeObserver(medir);
    largura.observe(el);
    return () => largura.disconnect();
  }, []);

  useEffect(() => {
    if (pequeno === null) return;
    const el = alvo.current!;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
    const toque = window.matchMedia("(pointer: coarse)").matches;
    let cancelado = false;
    let naTela = true;

    const pausarOuNao = () => {
      const c = cena.current;
      if (!c) return;
      if (naTela && !document.hidden && !atual.current.pausado) c.retomar();
      else c.pausar();
    };
    ajustar.current = pausarOuNao;

    const aoMover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      cena.current?.olhar(
        (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2),
        -(e.clientY - (r.top + r.height * 0.47)) / (window.innerHeight / 2),
      );
    };
    const aoMudarMovimento = () => cena.current?.parar(semMovimento.matches);
    const tela = new IntersectionObserver(([i]) => {
      naTela = i.isIntersecting;
      pausarOuNao();
    });
    const tamanho = new ResizeObserver(() => cena.current?.redimensionar(el.clientWidth, el.clientHeight));

    // O three só é baixado depois que a página já está usável.
    const comecar = async () => {
      try {
        const { criarCena } = await import("@/lib/robo/cena");
        if (cancelado) return;
        const nova = await criarCena(el, {
          fonte,
          detalhe: pequeno ? 0.36 : 1,
          deBusto: pequeno,
          dprMax: pequeno || toque ? 1.25 : 1.5,
          fps: toque ? 30 : 60,
          parada: semMovimento.matches,
          estado: atual.current.estado,
          aoPerder: () => atual.current.aoFalhar(),
        });
        if (cancelado) return nova?.descartar();
        if (!nova) return atual.current.aoFalhar();
        cena.current = nova;
        nova.estado(atual.current.estado);
        setPronta(true);
        tamanho.observe(el);
        tela.observe(el);
        pausarOuNao();
      } catch {
        if (!cancelado) atual.current.aoFalhar();
      }
    };
    const temOcioso = "requestIdleCallback" in window;
    const espera = temOcioso ? requestIdleCallback(comecar, { timeout: 1500 }) : setTimeout(comecar, 200);

    window.addEventListener("pointermove", aoMover, { passive: true });
    document.addEventListener("visibilitychange", pausarOuNao);
    semMovimento.addEventListener("change", aoMudarMovimento);
    return () => {
      cancelado = true;
      if (temOcioso) cancelIdleCallback(espera as number);
      else clearTimeout(espera);
      window.removeEventListener("pointermove", aoMover);
      document.removeEventListener("visibilitychange", pausarOuNao);
      semMovimento.removeEventListener("change", aoMudarMovimento);
      tela.disconnect();
      tamanho.disconnect();
      cena.current?.descartar();
      cena.current = null;
      setPronta(false);
    };
  }, [fonte, pequeno]);

  useEffect(() => cena.current?.estado(estado), [estado]);
  useEffect(() => ajustar.current(), [pausado]);

  return (
    <div
      ref={alvo}
      aria-hidden
      data-robo={pronta ? estado : "carregando"}
      className={`size-full overflow-hidden transition-opacity duration-700 motion-reduce:transition-none ${pronta ? "opacity-100" : "opacity-0"}`}
    />
  );
}
