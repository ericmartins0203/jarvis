"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import type { Hora } from "@/lib/horas/tipos";
import { dataPorExtenso } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { apagarHora, salvarHora, type Resposta } from "./acoes";

export type AlvoDeHora = { tipo: "nova"; data: string } | { tipo: "editar"; hora: Hora };

const campo = "w-full rounded-[4px] border border-linha bg-fundo px-2.5 py-1.5 text-[0.9375rem]";
const rotulo = "mb-1 block text-[0.8125rem] font-semibold";

const semResposta = (): Resposta => ({ ok: false, mensagem: "O JARVIS não respondeu. Tente de novo: repetir não duplica." });

/** Um UUID v4 sem depender de HTTPS (o randomUUID do navegador exige). */
function novoId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** Lançar horas à mão, ou mudar e apagar o que já foi gravado. */
export function EditorDeHora({ alvo, noRegistro, hoje, projetos, aoFechar }: {
  alvo: AlvoDeHora;
  /** O que o registro diz hoje desse dia e projeto; ausente quando ele não tem mais. */
  noRegistro?: number;
  hoje: string;
  projetos: string[];
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const primeiro = useRef<HTMLInputElement>(null);
  const [estado, salvar, salvando] = useActionState<Resposta | null, FormData>((antes, fd) => salvarHora(antes, fd).catch(semResposta), null);
  const [confirmando, setConfirmando] = useState(false);
  const [apagando, iniciarApagar] = useTransition();
  const [erroApagar, setErroApagar] = useState<string>();
  const h = alvo.tipo === "editar" ? alvo.hora : undefined;
  // O mesmo id em toda tentativa deste diálogo: repetir o envio não duplica.
  const [idDaHora] = useState(() => h?.id ?? novoId());
  const id = useId();
  const falhou = estado && !estado.ok ? estado : undefined;
  const erros = falhou?.erros ?? {};
  const mensagem = falhou?.mensagem || erroApagar;
  const daSugestao = h?.origem === "sugestao";
  const volta = daSugestao && noRegistro !== undefined;

  useEffect(() => {
    dialogo.current?.showModal();
    primeiro.current?.focus();
  }, []);
  useEffect(() => {
    if (estado?.ok) dialogo.current?.close();
  }, [estado]);

  const apagar = () =>
    iniciarApagar(async () => {
      const r = await apagarHora(h!.id, h!.versao).catch(semResposta);
      if (r.ok) dialogo.current?.close();
      else setErroApagar(r.mensagem);
    });

  return (
    <dialog
      ref={dialogo}
      onClose={aoFechar}
      aria-labelledby={`${id}-titulo`}
      className="m-auto w-[min(30rem,calc(100vw-1.5rem))] rounded-[6px] border border-linha bg-superficie p-0 text-tinta shadow-xl backdrop:bg-[#0b1016]/55"
    >
      <form
        // Envio manual: com `action`, o React 19 limpa o formulário mesmo quando a validação falha.
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          startTransition(() => salvar(dados));
        }}
        className="p-5 sm:p-6"
      >
        <input type="hidden" name="id" value={idDaHora} />
        <input type="hidden" name="versao" value={h?.versao ?? ""} />
        <input type="hidden" name="ciente" value={falhou?.jaConfirmado ?? 0} />
        <div className="flex items-baseline justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-[1.3125rem] font-bold tracking-[-0.01em]">
            {h ? "Editar horas" : "Lançar horas"}
          </h2>
          <button type="button" onClick={() => dialogo.current?.close()} className="text-[0.875rem] text-grafite hover:text-tinta">
            Fechar
          </button>
        </div>

        {daSugestao ? (
          <p className="mt-3 text-[0.9375rem]">
            <strong className="wrap-anywhere">{h.projeto}</strong>, {dataPorExtenso(h.data)}. Veio do registro, então o dia e o projeto não mudam.{" "}
            {volta ? `Ele diz ~${formatarMinutos(noRegistro)}.` : "Ele não mostra mais esse tempo."}
            <input type="hidden" name="projeto" value={h.projeto} />
            <input type="hidden" name="data" value={h.data} />
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
            <div>
              <label htmlFor={`${id}-projeto`} className={rotulo}>
                Projeto
              </label>
              <input
                ref={primeiro}
                id={`${id}-projeto`}
                name="projeto"
                list={`${id}-projetos`}
                defaultValue={h?.projeto}
                required
                maxLength={120}
                autoComplete="off"
                aria-invalid={Boolean(erros.projeto)}
                className={campo}
              />
              <datalist id={`${id}-projetos`}>
                {projetos.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <Erro texto={erros.projeto} />
            </div>
            <div>
              <label htmlFor={`${id}-data`} className={rotulo}>
                Dia
              </label>
              <input
                id={`${id}-data`}
                type="date"
                name="data"
                defaultValue={h?.data ?? (alvo.tipo === "nova" ? alvo.data : undefined)}
                max={hoje}
                required
                aria-invalid={Boolean(erros.data)}
                className={`${campo} w-auto`}
              />
              <Erro texto={erros.data} />
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-[7rem_1fr]">
          <div>
            <label htmlFor={`${id}-duracao`} className={rotulo}>
              Duração
            </label>
            <input
              ref={daSugestao ? primeiro : undefined}
              id={`${id}-duracao`}
              name="duracao"
              defaultValue={h?.minutos ? formatarMinutos(h.minutos) : undefined}
              required
              placeholder="1h30"
              autoComplete="off"
              aria-invalid={Boolean(erros.duracao)}
              className={campo}
            />
            <Erro texto={erros.duracao} />
          </div>
          <div>
            <label htmlFor={`${id}-nota`} className={rotulo}>
              Nota <span className="font-normal text-grafite">(opcional)</span>
            </label>
            <input id={`${id}-nota`} name="nota" defaultValue={h?.nota} maxLength={200} autoComplete="off" aria-invalid={Boolean(erros.nota)} className={campo} />
            <Erro texto={erros.nota} />
          </div>
        </div>

        {falhou?.jaConfirmado !== undefined && (
          <p role="alert" className="mt-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.875rem] text-oxido">
            Já há {formatarMinutos(falhou.jaConfirmado)} confirmadas do registro nesse dia e projeto. Se for o mesmo trabalho, vai contar em dobro.
          </p>
        )}
        {mensagem && (
          <p role="alert" className="mt-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.875rem] text-oxido">
            {mensagem}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={salvando || apagando} className="rounded-[4px] bg-tinta px-4 py-1.5 font-semibold text-fundo disabled:opacity-60">
            {salvando ? "Gravando…" : falhou?.jaConfirmado !== undefined ? "Somar mesmo assim" : h ? "Salvar" : "Lançar"}
          </button>
          <button type="button" onClick={() => dialogo.current?.close()} className="rounded-[4px] px-3 py-1.5 text-grafite hover:text-tinta">
            Cancelar
          </button>
          {h && (
            <div className="ml-auto flex flex-wrap items-center gap-2 text-[0.875rem]">
              {confirmando ? (
                <>
                  <span>{volta ? "Desfazer? A sugestão volta a esperar." : "Apagar de vez?"}</span>
                  <button type="button" onClick={apagar} disabled={apagando} className="rounded-[4px] bg-oxido px-2.5 py-1 font-semibold text-fundo disabled:opacity-60">
                    {volta ? "Desfazer" : "Apagar"}
                  </button>
                  <button type="button" onClick={() => setConfirmando(false)} className="px-1.5 py-1 text-grafite hover:text-tinta">
                    Manter
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmando(true)} className="px-1.5 py-1 text-oxido hover:underline">
                  {volta ? "Desfazer decisão" : "Apagar"}
                </button>
              )}
            </div>
          )}
        </div>
      </form>
    </dialog>
  );
}

function Erro({ texto }: { texto?: string }) {
  return texto ? <p className="mt-1 text-[0.8125rem] text-oxido">{texto}</p> : null;
}
