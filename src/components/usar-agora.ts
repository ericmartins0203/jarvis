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
    ler();
    const id = setInterval(ler, 60_000);
    return () => clearInterval(id);
  }, [fuso]);
  return agora;
}
