"use client";

import { useEffect, useState } from "react";

/** A altura da janela no computador; null no celular (e antes de montar), onde rolar é o normal. */
export function useAlturaDaJanela(): number | null {
  const [altura, setAltura] = useState<number | null>(null);
  useEffect(() => {
    const larga = window.matchMedia("(min-width: 64rem)");
    const medir = () => setAltura(larga.matches ? window.innerHeight : null);
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  return altura;
}
