"use client";

import { useEffect, useRef, useState } from "react";
import { bustoProcedural } from "@/lib/robo/busto";
import type { Cena } from "@/lib/robo/cena";
import type { EstadoDoRobo, FonteDePontos } from "@/lib/robo/tipos";

interface Props {
  estado: EstadoDoRobo;
  /** Para a cena (com o editor aberto, por exemplo). */
  pausado?: boolean;
  /** De onde vêm os pontos. Troque aqui para usar uma imagem ou um modelo. */
  fonte?: FonteDePontos;
  /** Sem WebGL, ou se a cena falhar: a página fecha o espaço. */
  aoFalhar: () => void;
}

/** O robô. É enfeite com função: o estado também está escrito na página. */
export function Robo({ estado, pausado = false, fonte = bustoProcedural, aoFalhar }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const cena = useRef<Cena | null>(null);
  const [pronta, setPronta] = useState(false);
  const atual = useRef({ estado, pausado, aoFalhar });
  atual.current = { estado, pausado, aoFalhar };
  const ajustar = useRef(() => {});

  useEffect(() => {
    const el = alvo.current!;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
    const leve = window.matchMedia("(pointer: coarse)").matches || el.clientWidth < 260;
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
      if (e.pointerType !== "mouse" || leve) return;
      const r = el.getBoundingClientRect();
      cena.current?.olhar(
        (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2),
        -(e.clientY - (r.top + r.height * 0.4)) / (window.innerHeight / 2),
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
          pontos: leve ? 2000 : 9000,
          dprMax: leve ? 1.25 : 1.5,
          fps: leve ? 30 : 60,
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
    };
  }, [fonte]);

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
