"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Decisao, Registrado, Sugestao } from "@/lib/horas/tipos";
import { lerDuracao, MINUTOS_DO_DIA } from "@/lib/horas/regras";
import { dataPorExtenso } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { decidir } from "./acoes";
import type { Executar } from "./quadro";

const discreto = "min-h-9 rounded-[4px] px-2 text-grafite hover:text-tinta disabled:opacity-60";
const contorno = "min-h-9 rounded-[4px] border border-linha px-3 hover:border-grafite disabled:opacity-60";
const cheio = "min-h-9 rounded-[4px] bg-tinta px-3 font-semibold text-fundo disabled:opacity-60";

interface Props {
  sugestoes: Sugestao[];
  hojeAteAgora: Registrado[];
  ocupado: boolean;
  executar: Executar;
}

/** O que o registro sugere: cada dia encerrado espera confirmar, corrigir ou descartar. */
export function Sugestoes({ sugestoes, hojeAteAgora, ocupado, executar }: Props) {
  const secao = useRef<HTMLElement>(null);
  const [confirmando, setConfirmando] = useState(false);
  // A linha decidida some e o foco sumiria com ela: vai para a que tomou o lugar, ou para o título.
  const foco = useRef<number | null>(null);
  useEffect(() => {
    const posicao = foco.current;
    if (posicao === null) return;
    foco.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const linhas = secao.current?.querySelectorAll<HTMLElement>("[data-sugestao]") ?? [];
    const destino = linhas[Math.min(posicao, linhas.length - 1)]?.querySelector("button") ?? secao.current?.querySelector("h2");
    destino?.focus({ preventScroll: true });
  }, [sugestoes]);

  if (sugestoes.length === 0 && hojeAteAgora.length === 0) return null;

  const aplicar = (decisoes: Decisao[], posicao: number) =>
    executar(() => {
      foco.current = posicao;
      return decidir(decisoes);
    });
  // Onde já há horas lançadas, confirmar soma em dobro: só uma a uma, com o aviso à vista.
  const livres = sugestoes.filter((s) => s.jaLancado === 0);
  const deFora = sugestoes.length - livres.length;
  const totalLivre = formatarMinutos(livres.reduce((t, s) => t + s.minutos, 0));
  const dias = [...new Set(sugestoes.map((s) => s.data))];

  return (
    <section ref={secao} className="mt-10 max-w-[46rem]" aria-labelledby="sugestoes">
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="sugestoes" tabIndex={-1} className="text-[1.3125rem] font-bold tracking-[-0.01em] outline-none">
          Sugestões
        </h2>
        {livres.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-[0.875rem] sm:ml-auto">
            {confirmando ? (
              <>
                <span>
                  Confirmar {livres.length}, {totalLivre} no total?
                  {deFora > 0 && ` ${deFora === 1 ? "Uma fica" : `${deFora} ficam`} de fora, por já ter horas no dia.`}
                </span>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={async () => {
                    await aplicar(livres.map((s) => ({ ...s, gravar: s.minutos })), 0);
                    setConfirmando(false);
                  }}
                  className={cheio}
                >
                  Confirmar as {livres.length}
                </button>
                <button type="button" onClick={() => setConfirmando(false)} className={discreto}>
                  Voltar
                </button>
              </>
            ) : (
              <button type="button" disabled={ocupado} onClick={() => setConfirmando(true)} className={contorno}>
                Confirmar todas
              </button>
            )}
          </div>
        )}
      </div>

      {dias.map((dia) => (
        <div key={dia} className="mt-3">
          <h3 className="text-[0.875rem] text-grafite first-letter:uppercase">{dataPorExtenso(dia)}</h3>
          <ul className="mt-1 divide-y divide-linha border-y border-linha">
            {sugestoes.map((s, i) =>
              s.data === dia ? <LinhaDeSugestao key={s.projeto} s={s} ocupado={ocupado} aoDecidir={(gravar) => aplicar([{ ...s, gravar }], i)} /> : null,
            )}
          </ul>
        </div>
      ))}

      {hojeAteAgora.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[0.875rem] text-grafite">Hoje, até agora (dá para confirmar amanhã)</h3>
          <ul className="mt-1 divide-y divide-linha border-y border-linha text-[0.9375rem]">
            {hojeAteAgora.map((t) => (
              <li key={t.projeto} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 wrap-anywhere">{t.projeto}</span>
                <span className="text-grafite tabular-nums">~{formatarMinutos(t.minutos)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function LinhaDeSugestao({ s, ocupado, aoDecidir }: { s: Sugestao; ocupado: boolean; aoDecidir: (gravar: number) => Promise<unknown> }) {
  const [corrigindo, setCorrigindo] = useState(false);
  const [erro, setErro] = useState<string>();
  const botaoCorrigir = useRef<HTMLButtonElement>(null);
  const id = useId();
  const nome = `${s.projeto}, ${dataPorExtenso(s.data)}`;

  const fechar = () => {
    setCorrigindo(false);
    setErro(undefined);
    requestAnimationFrame(() => botaoCorrigir.current?.focus());
  };
  const salvar = async (texto: string) => {
    const min = lerDuracao(texto);
    if (min === undefined) return setErro("Use 45m, 1h ou 1h30.");
    if (min <= 0) return setErro("Para tirar, use Descartar.");
    if (min > MINUTOS_DO_DIA) return setErro("Um dia tem 24h.");
    setErro(undefined);
    await aoDecidir(min);
  };

  return (
    <li data-sugestao className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[0.9375rem]">
      <span className="min-w-0 flex-1 basis-[12rem] wrap-anywhere">
        {s.projeto} <strong className="ml-1 whitespace-nowrap tabular-nums">~{formatarMinutos(s.minutos)}</strong>
        {s.jaLancado > 0 && (
          <span className="block text-[0.8125rem] text-oxido">
            Já há {formatarMinutos(s.jaLancado)} de cronômetro ou lançadas à mão nesse dia e projeto. Confirmar soma as duas.
          </span>
        )}
      </span>
      {corrigindo ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void salvar(String(new FormData(e.currentTarget).get("duracao") ?? ""));
          }}
          onKeyDown={(e) => e.key === "Escape" && fechar()}
          className="flex flex-wrap items-center gap-2 text-[0.875rem]"
        >
          <label htmlFor={id} className="text-grafite">
            Foram<span className="sr-only"> em {nome}</span>
          </label>
          <input
            id={id}
            name="duracao"
            defaultValue={formatarMinutos(s.minutos)}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            autoComplete="off"
            aria-invalid={Boolean(erro)}
            aria-describedby={erro ? `${id}-erro` : undefined}
            className="min-h-9 w-20 rounded-[4px] border border-linha bg-superficie px-2"
          />
          <button type="submit" disabled={ocupado} className={cheio}>
            Gravar
          </button>
          <button type="button" onClick={fechar} className={discreto}>
            Voltar
          </button>
          {erro && (
            <span id={`${id}-erro`} role="alert" className="basis-full text-[0.8125rem] text-oxido">
              {erro}
            </span>
          )}
        </form>
      ) : (
        <span className="-ml-2 flex items-center gap-1 text-[0.875rem] sm:ml-0">
          <button type="button" disabled={ocupado} onClick={() => aoDecidir(s.minutos)} aria-label={`Confirmar ${nome}`} className={`${contorno} ml-2 font-semibold sm:ml-0`}>
            Confirmar
          </button>
          <button ref={botaoCorrigir} type="button" disabled={ocupado} onClick={() => setCorrigindo(true)} aria-label={`Corrigir ${nome}`} className={discreto}>
            Corrigir
          </button>
          <button type="button" disabled={ocupado} onClick={() => aoDecidir(0)} aria-label={`Descartar ${nome}`} className={discreto}>
            Descartar
          </button>
        </span>
      )}
    </li>
  );
}
