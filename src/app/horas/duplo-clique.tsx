"use client";

import { useEffect, useRef, useState } from "react";

// O segundo clique (ou Enter) de um duplo clique nunca decide outra coisa. Nada aqui
// depende da velocidade: vale para quem clica devagar e para um servidor lento.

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

/**
 * Ao fechar, o diálogo devolve o foco ao botão de onde a pessoa veio, e outro Enter o
 * apertaria. Passa o foco para a volta dele: o lugar mais perto com `tabIndex={-1}`.
 */
export function soltarBotao() {
  const atual = document.activeElement;
  if (atual?.matches("button, a")) atual.closest<HTMLElement>("[tabindex='-1']")?.focus({ preventScroll: true });
}

const PERTO = 24;
/** Passado isso, já é outro gesto: Começar e, bem depois, Parar no mesmo ponto. */
const MESMO_GESTO = 10_000;
const ponto = (e: { pageX: number; pageY: number; timeStamp: number; target: EventTarget | null }) => ({
  x: e.pageX,
  y: e.pageY,
  quando: e.timeStamp,
  alvo: (e.target as Element).closest("button, a"),
});
const naTela = (el: Element) => el.isConnected && el.getClientRects().length > 0;

/**
 * Um diálogo que fecha, ou outra semana que abre, põe outro botão debaixo do cursor, e o
 * segundo clique cairia nele. Para o `onClickCapture` da página: se o botão do clique
 * anterior saiu da tela, um clique no mesmo ponto não vale. O seguinte vale.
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
    // Pelo teclado (detail 0), o clique não tem lugar. Errar o botão por pouco e acertar depois vale.
    if (e.detail === 0 || !agora.alvo || !antes?.alvo || naTela(antes.alvo)) return;
    if (Math.hypot(antes.x - agora.x, antes.y - agora.y) > PERTO || agora.quando - antes.quando > MESMO_GESTO) return;
    anterior.current = agora;
    e.preventDefault();
    e.stopPropagation();
  };
}
