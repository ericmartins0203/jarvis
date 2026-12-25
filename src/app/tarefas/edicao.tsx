"use client";

import { createContext, startTransition, useCallback, useContext, useMemo, useOptimistic, useRef, useState } from "react";
import { concluida, movida, paraTarefa, reaberta } from "@/lib/tarefas/regras";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { marcarConcluida, moverTarefa, type Resposta } from "./acoes";
import { EditorDeTarefa, type Alvo } from "./editor";

/** O que os componentes de tarefa podem pedir: abrir o editor, concluir e mudar o dia. */
export interface Edicao {
  nova: (padrao?: { prazo?: string; hora?: string; projeto?: string }) => void;
  editar: (t: Tarefa) => void;
  alternar: (t: Tarefa) => void;
  /** Muda o dia e o horário; sem `hora`, o horário fica como está; null tira. */
  mover: (t: Tarefa, prazo: string, hora?: string | null) => void;
}

const Contexto = createContext<Edicao | null>(null);

/** null fora do quadro (a tela fica só de leitura). */
export function useEdicao(): Edicao | null {
  return useContext(Contexto);
}

/** O pedido nem chegou (rede ou servidor fora): vira aviso, não erro de página. */
const semResposta = (): Resposta => ({ ok: false, mensagem: "O JARVIS não respondeu. Nada foi gravado; tente de novo." });

type Marca = { id: string; feita: boolean } | { id: string; prazo: string; hora?: string | null };

/** A mesma regra do servidor, para a tela não mostrar uma coisa e o banco gravar outra. */
function prever(t: Tarefa, m: Marca, hoje: string): Tarefa {
  const estado = "prazo" in m ? movida(t, m.prazo, m.hora, hoje) : m.feita ? concluida(t, hoje) : reaberta(t, hoje);
  return { ...paraTarefa(t.id, t.ordem, estado, t.extras), versao: t.versao };
}

/**
 * Estado de edição do quadro: o diálogo aberto e as mudanças otimistas
 * (a tarefa muda na hora; se o servidor recusar, volta e aparece o aviso).
 */
export function useQuadroEditavel(tarefas: Tarefa[], hoje: string, projetos: string[]) {
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [aberturas, setAberturas] = useState(0);
  const [aviso, setAviso] = useState<string>();
  const [otimistas, marcar] = useOptimistic(tarefas, (lista: Tarefa[], m: Marca) =>
    lista.map((t) => (t.id === m.id ? prever(t, m, hoje) : t)),
  );

  // Mover de novo antes de a tela reler: a tarefa ainda traz a versão antiga. Cada
  // movimento anota de qual versão para qual foi, e o seguinte espera a vez dele.
  // Mudança de outra pessoa não entra aqui, então continua sendo recusada.
  const sucessoras = useRef(new Map<string, string>());
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const versaoAtual = useCallback((t: Tarefa) => {
    let versao = t.versao;
    for (let v = versao; v; v = sucessoras.current.get(`${t.id} ${v}`)) versao = v;
    return versao;
  }, []);

  const abrir = useCallback((a: Alvo) => {
    setAlvo(a);
    setAberturas((n) => n + 1);
  }, []);

  const alternar = useCallback(
    (t: Tarefa) =>
      startTransition(async () => {
        setAviso(undefined);
        marcar({ id: t.id, feita: !t.feita });
        const r = await marcarConcluida(t.id, !t.feita).catch(semResposta);
        if (!r.ok) setAviso(r.mensagem);
      }),
    [marcar],
  );

  const mover = useCallback(
    (t: Tarefa, prazo: string, hora?: string | null) => {
      if (t.prazo === prazo && (hora === undefined || (t.hora ?? null) === hora)) return;
      startTransition(async () => {
        setAviso(undefined);
        marcar({ id: t.id, prazo, hora });
        const vez = fila.current.then(async () => {
          // Só o dia (no mês) não atropela nada: o servidor mantém o resto.
          const versao = hora === undefined ? undefined : versaoAtual(t);
          const r = await moverTarefa(t.id, prazo, hora, versao).catch(semResposta);
          if (r.ok && versao && r.versao) sucessoras.current.set(`${t.id} ${versao}`, r.versao);
          return r;
        });
        fila.current = vez;
        const r = await vez;
        if (!r.ok) setAviso(r.mensagem);
      });
    },
    [marcar, versaoAtual],
  );

  const edicao = useMemo<Edicao>(
    () => ({
      nova: (padrao) => abrir({ tipo: "nova", padrao }),
      editar: (tarefa) => abrir({ tipo: "editar", tarefa }),
      alternar,
      mover,
    }),
    [abrir, alternar, mover],
  );

  const editor = alvo && (
    <EditorDeTarefa
      key={aberturas}
      alvo={alvo}
      hoje={hoje}
      projetos={projetos}
      versaoAtual={versaoAtual}
      aoFechar={() => setAlvo(null)}
    />
  );

  return { tarefas: otimistas, edicao, editor, aviso, limparAviso: () => setAviso(undefined) };
}

export function ProvedorDeEdicao({ valor, children }: { valor: Edicao; children: React.ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
