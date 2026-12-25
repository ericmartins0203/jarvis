"use client";

import { useEffect, useRef, useState } from "react";

// O segundo clique (ou Enter) de um duplo clique nunca decide outra coisa. Nada aqui
// depende de tempo: vale para quem clica devagar e para um servidor lento.

/**
 * Botão que abre algo que grava ou apaga. Aberto, ele mesmo vira "Voltar", no mesmo
 * lugar e do mesmo tamanho: o segundo clique só desfaz o primeiro. Quem confirma fica
 * ao lado ou embaixo, nunca no lugar dele.
 */
export function Alternar({ aberto, aoMudar, disabled, rotulo, className, children }: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  disabled?: boolean;
  /** Nome acessível, quando o texto visível não basta. */
  rotulo?: string;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <button type="button" disabled={disabled} aria-label={aberto ? undefined : rotulo} onClick={() => aoMudar(!aberto)} className={className}>
      <span className="grid justify-items-center">
        <span className={`[grid-area:1/1] ${aberto ? "invisible" : ""}`}>{children}</span>
        <span className={`[grid-area:1/1] ${aberto ? "" : "invisible"}`}>Voltar</span>
      </span>
    </button>
  );
}

/**
 * Depois de uma resposta, o foco vai para um lugar sem botão: outro Enter não decide nada, e
 * o leitor de tela lê o resultado. Devolve a ref do lugar (com `tabIndex={-1}`) e a função
 * para chamar junto com a mudança da tela. Não tira o foco de quem já foi para outra parte.
 */
export function useFocoNoLugar<T extends HTMLElement>() {
  const lugar = useRef<T>(null);
  const [mudancas, setMudancas] = useState(0);
  useEffect(() => {
    const atual = document.activeElement;
    if (mudancas > 0 && (!atual || atual === document.body || lugar.current?.contains(atual))) {
      lugar.current?.focus({ preventScroll: true });
    }
  }, [mudancas]);
  return [lugar, () => setMudancas((n) => n + 1)] as const;
}

const PERTO = 24;
const ponto = (e: { pageX: number; pageY: number; target: EventTarget | null }) => ({
  x: e.pageX,
  y: e.pageY,
  botao: (e.target as Element).closest("button"),
});

/**
 * Um diálogo que fecha, ou outra semana que abre, põe outro botão debaixo do cursor, e o
 * segundo clique cairia nele. Para o `onClickCapture` de quem precisa: um clique no mesmo
 * ponto do anterior, em outro botão, não vale. O seguinte, já no botão, vale.
 */
export function useBarrarRepetido() {
  const anterior = useRef<ReturnType<typeof ponto>>(null);
  useEffect(() => {
    const anotar = (e: MouseEvent) => void (anterior.current = ponto(e));
    window.addEventListener("click", anotar);
    return () => window.removeEventListener("click", anotar);
  }, []);
  return (e: React.MouseEvent) => {
    const [antes, agora] = [anterior.current, ponto(e)];
    // Pelo teclado (detail 0), o clique não tem lugar.
    if (e.detail === 0 || !antes || !agora.botao || antes.botao === agora.botao) return;
    if (Math.hypot(antes.x - agora.x, antes.y - agora.y) > PERTO) return;
    anterior.current = agora;
    e.preventDefault();
    e.stopPropagation();
  };
}
