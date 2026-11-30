import { prazoRelativo } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/parser";
import { grupoDe } from "@/lib/tarefas/visao";

interface Props {
  t: Tarefa;
  hoje: string;
  /** Esconde o prazo (quando a coluna ou o grupo já diz o dia). */
  semPrazo?: boolean;
  /** Esconde o projeto (quando a seção já é do projeto). */
  semProjeto?: boolean;
  /** Versão menor, para as colunas estreitas da semana. */
  compacta?: boolean;
  aoEscolherProjeto?: (projeto: string) => void;
}

/** Uma tarefa. Só leitura: quem muda o tarefas.md é a skill `tarefas`. */
export function LinhaTarefa({ t, hoje, semPrazo, semProjeto, compacta, aoEscolherProjeto }: Props) {
  const grupo = t.feita ? undefined : grupoDe(t, hoje);
  const atrasada = grupo === "atrasadas";

  return (
    <li className={compacta ? "flex gap-2 py-2 text-[0.875rem]" : "flex gap-3 py-2.5"}>
      <Marcador feita={t.feita} atrasada={atrasada} pequeno={compacta} />
      <div className="min-w-0 flex-1">
        <p
          className={
            t.feita
              ? "text-grafite line-through decoration-1"
              : "leading-snug text-pretty"
          }
        >
          {t.texto}
        </p>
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
              <span>{t.projeto}</span>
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

function Marcador({ feita, atrasada, pequeno }: { feita: boolean; atrasada: boolean; pequeno?: boolean }) {
  const tamanho = pequeno ? "size-[0.875rem] border-[1.5px]" : "size-[1.125rem] border-2";
  if (feita) {
    return (
      <span
        aria-label="feita"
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
      className={`mt-[3px] shrink-0 rounded-full ${tamanho} ${atrasada ? "border-oxido" : "border-grafite/70"}`}
    />
  );
}
