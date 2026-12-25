"use client";

import { useEffect } from "react";

/** Digitando num campo, as teclas são do campo, não atalhos. */
function digitando(alvo: EventTarget | null) {
  const el = alvo as HTMLElement | null;
  return Boolean(el?.closest("input, textarea, select, [contenteditable=true], dialog"));
}

/** "n" abre uma nova tarefa, fora dos campos de texto. */
export function useAtalhoNova(abrir: () => void) {
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "n" || e.metaKey || e.ctrlKey || e.altKey || digitando(e.target)) return;
      e.preventDefault();
      abrir();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });
}
