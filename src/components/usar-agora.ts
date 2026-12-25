"use client";

import { useEffect, useState } from "react";
import { hojeNoFuso, minutosDaHora } from "@/lib/tarefas/datas";

/** O dia e o minuto de agora, no fuso do JARVIS. null até montar, para não divergir do servidor. */
export function useAgora(fuso: string) {
  const [agora, setAgora] = useState<{ dia: string; min: number } | null>(null);
  useEffect(() => {
    const hora = new Intl.DateTimeFormat("en-GB", { timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const ler = () => {
      const d = new Date();
      setAgora({ dia: hojeNoFuso(fuso, d), min: minutosDaHora(hora.format(d)) });
    };
    // Acorda na virada de cada minuto, para o relógio da tela não ficar atrasado.
    let id: ReturnType<typeof setTimeout>;
    const marcar = () => {
      ler();
      id = setTimeout(marcar, 60_050 - (Date.now() % 60_000));
    };
    marcar();
    return () => clearTimeout(id);
  }, [fuso]);
  return agora;
}
