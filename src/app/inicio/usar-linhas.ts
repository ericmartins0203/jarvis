"use client";

import { useEffect, useState } from "react";

/** O que não é linha de tarefa na coluna da esquerda, e a altura média de uma linha. */
const FIXO = 470;
const LINHA = 54;

/** Quantas tarefas cabem sem rolar a página. null no celular, onde rolar é o normal. */
export function useLinhasQueCabem(): number | null {
  const [cabem, setCabem] = useState<number | null>(null);
  useEffect(() => {
    const larga = window.matchMedia("(min-width: 64rem)");
    const medir = () => setCabem(larga.matches ? Math.max(4, Math.min(13, Math.floor((window.innerHeight - FIXO) / LINHA))) : null);
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  return cabem;
}
