"use client";

import { prazoRelativo } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { grupoDe } from "@/lib/tarefas/visao";
import { useEdicao } from "./edicao";

interface Props {
  t: Tarefa;
  hoje: string;
  /** Esconde o prazo (quando a coluna ou o grupo já diz o dia). */
  semPrazo?: boolean;
  /** Esconde o projeto (quando a seção já é do projeto). */
  semProjeto?: boolean;
  /** Versão menor, para as colunas estreitas da semana. */
  compacta?: boolean;
  /** O texto pode aparecer cortado: a dica do mouse traz ele inteiro. */
  cortada?: boolean;
  aoEscolherProjeto?: (projeto: string) => void;
}

/** Uma tarefa. O círculo conclui ou reabre; o texto abre o editor. */
export function LinhaTarefa({ t, hoje, semPrazo, semProjeto, compacta, cortada, aoEscolherProjeto }: Props) {
  const edicao = useEdicao();
  const grupo = t.feita ? undefined : grupoDe(t, hoje);
  const atrasada = grupo === "atrasadas";
  const classeTexto = `wrap-anywhere ${t.feita ? "text-grafite line-through decoration-1" : "leading-snug text-pretty"}`;

  return (
    <li className={compacta ? "flex gap-2 py-2 text-[0.875rem]" : "flex gap-3 py-2.5"}>
      {edicao ? (
        <button
          type="button"
          onClick={() => edicao.alternar(t)}
          aria-label={t.feita ? `Reabrir: ${t.texto}` : `Concluir: ${t.texto}`}
          title={t.feita ? "Reabrir" : "Concluir"}
          // O ::before estica a área de toque para 40 px sem mexer no desenho.
          className="group relative -m-1.5 self-start rounded-full p-1.5 before:absolute before:-inset-[5px]"
        >
          <Marcador feita={t.feita} atrasada={atrasada} pequeno={compacta} interativo />
        </button>
      ) : (
        <Marcador feita={t.feita} atrasada={atrasada} pequeno={compacta} />
      )}
      <div className="min-w-0 flex-1">
        {edicao ? (
          <button
            type="button"
            onClick={() => edicao.editar(t)}
            title={cortada ? t.texto : undefined}
            className={`relative block w-full text-left ${aoEscolherProjeto ? "" : "before:absolute before:inset-x-0 before:-inset-y-2.5"} hover:underline hover:decoration-linha hover:underline-offset-[3px] ${classeTexto}`}
          >
            {t.texto}
          </button>
        ) : (
          <p className={classeTexto}>{t.texto}</p>
        )}
        <div
          className={`mt-1 flex flex-wrap items-baseline gap-y-1 text-grafite ${compacta ? "gap-x-2 text-[0.75rem]" : "gap-x-3 text-[0.8125rem]"}`}
        >
          {!t.feita && t.prazo && !semPrazo && (
            <span
              className={atrasada ? "font-semibold text-oxido" : grupo === "hoje" ? "font-semibold text-tinta" : ""}
              title={`Prazo: ${t.prazo}`}
            >
              {prazoRelativo(t.prazo, hoje)}
            </span>
          )}
          {!t.feita && t.hora && (
            <span className="tabular-nums" title="Horário">
              {t.hora}
            </span>
          )}
          {!t.feita && t.status === "fazendo" && (
            <span className="rounded-[3px] border border-sinal px-1.5 py-px text-[0.75rem] font-semibold text-tinta">fazendo</span>
          )}
          {t.feita && t.feito && <span>feita {prazoRelativo(t.feito, hoje)}</span>}
          {t.prio === "alta" && (
            <span className="rounded-[3px] bg-tinta px-1.5 py-px text-[0.75rem] font-semibold text-fundo">
              alta
            </span>
          )}
          {t.prio === "baixa" && <span title="Prioridade baixa">baixa</span>}
          {t.projeto && !semProjeto &&
            (aoEscolherProjeto ? (
              <button
                type="button"
                onClick={() => aoEscolherProjeto(t.projeto!)}
                className="underline decoration-linha underline-offset-[3px] hover:text-tinta hover:decoration-grafite"
                title={`Ver só ${t.projeto}`}
              >
                {t.projeto}
              </button>
            ) : (
              <span className="tarefa-projeto">{t.projeto}</span>
            ))}
          {t.est && <span title="Estimativa">{t.est}</span>}
          {t.adiada > 0 && (
            <span
              className={t.adiada >= 3 ? "font-semibold text-oxido" : ""}
              title={t.adiada >= 3 ? "Adiada 3 vezes ou mais: vale quebrar ou largar?" : undefined}
            >
              adiada {t.adiada}×
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

function Marcador({
  feita,
  atrasada,
  pequeno,
  interativo,
}: {
  feita: boolean;
  atrasada: boolean;
  pequeno?: boolean;
  interativo?: boolean;
}) {
  const tamanho = pequeno ? "size-[0.875rem] border-[1.5px]" : "size-[1.125rem] border-2";
  if (feita) {
    return (
      <span
        aria-label={interativo ? undefined : "feita"}
        className={`mt-[3px] grid shrink-0 place-items-center rounded-full border-grafite bg-grafite text-fundo ${tamanho}`}
      >
        <svg viewBox="0 0 12 12" className={pequeno ? "size-2" : "size-2.5"} aria-hidden>
          <path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`mt-[3px] block shrink-0 rounded-full ${tamanho} ${atrasada ? "border-oxido" : "border-grafite/70"} ${
        interativo ? "group-hover:border-tinta group-hover:bg-tinta/10" : ""
      }`}
    />
  );
}
