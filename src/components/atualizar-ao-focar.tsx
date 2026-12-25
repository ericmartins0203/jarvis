"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const A_CADA_MS = 20_000;

/**
 * Relê os dados do servidor quando a janela ganha foco e a cada 20 s com a aba
 * visível: o Claude também muda as tarefas, pelo MCP.
 */
export function AtualizarAoFocar() {
  const router = useRouter();
  useEffect(() => {
    let relendo = false;
    const reler = async () => {
      // Com um diálogo aberto, espera: nada troca por baixo de quem está digitando.
      if (relendo || document.visibilityState !== "visible" || document.querySelector("dialog[open]")) return;
      relendo = true;
      try {
        // Com o servidor fora do ar, o refresh() do Next recarrega a página e
        // deixa a tela de erro do navegador. Só relê se ele responder.
        if ((await fetch("/api/tarefas", { cache: "no-store" })).ok) router.refresh();
      } catch {
        // Tenta de novo na próxima vez.
      } finally {
        relendo = false;
      }
    };
    document.addEventListener("visibilitychange", reler);
    window.addEventListener("focus", reler);
    const id = setInterval(reler, A_CADA_MS);
    return () => {
      document.removeEventListener("visibilitychange", reler);
      window.removeEventListener("focus", reler);
      clearInterval(id);
    };
  }, [router]);
  return null;
}
