"use client";

import { useCallback, useEffect, useState } from "react";
import type { EstadoAgenda, Intervalo, RespostaAgenda } from "@/lib/agenda/tipos";

const A_CADA_MS = 5 * 60_000;

function semDados(estado: EstadoAgenda): RespostaAgenda {
  return { estado, eventos: [], feriados: [], desatualizada: false, incompleta: false };
}

/**
 * A agenda do intervalo, pedida pelo navegador: as tarefas aparecem sem
 * esperar o Google. Relê ao voltar para a aba e a cada 5 min com ela visível.
 * null = ainda não chegou.
 */
export function useAgenda(intervalo: Intervalo | null): { agenda: RespostaAgenda | null; recarregar: () => void } {
  const [lida, setLida] = useState<{ chave: string; agenda: RespostaAgenda } | null>(null);
  const [vez, setVez] = useState(0);
  const chave = intervalo ? `de=${intervalo.de}&ate=${intervalo.ate}` : null;

  useEffect(() => {
    if (!chave) return;
    const corte = new AbortController();
    fetch(`/api/agenda?${chave}`, { signal: corte.signal })
      .then(async (r) => {
        // 403: aberto por um endereço que não lê a agenda. Não é falha do Google: silêncio.
        if (!r.ok && r.status !== 403) throw new Error(String(r.status));
        const agenda = r.ok ? ((await r.json()) as RespostaAgenda) : semDados("nao-configurada");
        if (!corte.signal.aborted) setLida({ chave, agenda });
      })
      .catch(() => {
        if (corte.signal.aborted) return;
        // Nem o JARVIS respondeu: mantém o que já estava na tela para este intervalo.
        setLida((antes) => (antes?.chave === chave ? antes : { chave, agenda: semDados("indisponivel") }));
      });
    return () => corte.abort();
  }, [chave, vez]);

  const recarregar = useCallback(() => setVez((v) => v + 1), []);

  useEffect(() => {
    const seVisivel = () => {
      if (document.visibilityState === "visible") recarregar();
    };
    document.addEventListener("visibilitychange", seVisivel);
    const id = setInterval(seVisivel, A_CADA_MS);
    return () => {
      document.removeEventListener("visibilitychange", seVisivel);
      clearInterval(id);
    };
  }, [recarregar]);

  return { agenda: lida && lida.chave === chave ? lida.agenda : null, recarregar };
}
