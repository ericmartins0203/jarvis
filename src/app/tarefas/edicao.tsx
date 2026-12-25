"use client";

import { createContext, startTransition, useCallback, useContext, useMemo, useOptimistic, useState } from "react";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { marcarConcluida } from "./acoes";
import { EditorDeTarefa, type Alvo } from "./editor";

/** O que os componentes de tarefa podem pedir: abrir o editor e concluir. */
export interface Edicao {
  nova: (padrao?: { prazo?: string; hora?: string; projeto?: string }) => void;
  editar: (t: Tarefa) => void;
  alternar: (t: Tarefa) => void;
}

const Contexto = createContext<Edicao | null>(null);

/** null fora do quadro (a tela fica só de leitura). */
export function useEdicao(): Edicao | null {
  return useContext(Contexto);
}

type Marca = { id: string; feita: boolean };

/**
 * Estado de edição do quadro: o diálogo aberto e a conclusão otimista
 * (a tarefa muda na hora; se o servidor recusar, volta e aparece o aviso).
 */
export function useQuadroEditavel(tarefas: Tarefa[], hoje: string, projetos: string[]) {
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [aberturas, setAberturas] = useState(0);
  const [aviso, setAviso] = useState<string>();
  const [otimistas, marcar] = useOptimistic(tarefas, (lista: Tarefa[], m: Marca) =>
    lista.map((t) =>
      t.id === m.id ? { ...t, feita: m.feita, status: m.feita ? "feita" : "a_fazer", feito: m.feita ? hoje : undefined } : t,
    ),
  );

  const abrir = useCallback((a: Alvo) => {
    setAlvo(a);
    setAberturas((n) => n + 1);
  }, []);

  const alternar = useCallback(
    (t: Tarefa) =>
      startTransition(async () => {
        setAviso(undefined);
        marcar({ id: t.id, feita: !t.feita });
        const r = await marcarConcluida(t.id, !t.feita);
        if (!r.ok) setAviso(r.mensagem);
      }),
    [marcar],
  );

  const edicao = useMemo<Edicao>(
    () => ({
      nova: (padrao) => abrir({ tipo: "nova", padrao }),
      editar: (tarefa) => abrir({ tipo: "editar", tarefa }),
      alternar,
    }),
    [abrir, alternar],
  );

  const editor = alvo && (
    <EditorDeTarefa key={aberturas} alvo={alvo} hoje={hoje} projetos={projetos} aoFechar={() => setAlvo(null)} />
  );

  return { tarefas: otimistas, edicao, editor, aviso, limparAviso: () => setAviso(undefined) };
}

export function ProvedorDeEdicao({ valor, children }: { valor: Edicao; children: React.ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
