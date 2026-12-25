"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { Ciencia, Hora } from "@/lib/horas/tipos";
import { dataPorExtenso } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { apagarHora, salvarHora, type Resposta } from "./acoes";
import { Alternar, soltarBotao } from "./duplo-clique";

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
  const formulario = useRef<HTMLFormElement>(null);
  const primeiro = useRef<HTMLInputElement>(null);
  const [falhou, setFalhou] = useState<Extract<Resposta, { ok: false }>>();
  const [ocupado, iniciar] = useTransition();
  const [apagando, setApagando] = useState(false);
  const h = alvo.tipo === "editar" ? alvo.hora : undefined;
  // O mesmo id em toda tentativa deste diálogo: repetir o envio não duplica.
  const [idDaHora] = useState(() => h?.id ?? novoId());
  const id = useId();
  const erros = falhou?.erros ?? {};
  const emDobro = falhou?.emDobro;
  const daSugestao = h?.origem === "sugestao";
  const volta = daSugestao && noRegistro !== undefined;

  useEffect(() => {
    dialogo.current?.showModal();
    primeiro.current?.focus();
  }, []);

  /** Fechar por um botão ou Enter daqui. O Esc fica com o navegador: devolve o foco a quem abriu. */
  const fechar = () => {
    dialogo.current?.close();
    soltarBotao();
  };
  const enviar = (acao: () => Promise<Resposta>) =>
    iniciar(async () => {
      const r = await acao().catch(semResposta);
      if (r.ok) fechar();
      else setFalhou(r);
    });
  /** `aceito` é o aviso de tempo em dobro que a pessoa mandou somar mesmo assim. Só vem do botão do aviso, nunca do Enter. */
  const salvar = (aceito?: Ciencia) => {
    const dados = new FormData(formulario.current!);
    if (aceito) for (const c of ["data", "projeto", "minutos"] as const) dados.set(`ciente-${c}`, String(aceito[c]));
    enviar(() => salvarHora(dados));
  };
  // O aviso é de um dia e projeto: mudou um deles, não vale mais.
  const esquecerAviso = () => emDobro && setFalhou(undefined);

  return (
    <dialog
      ref={dialogo}
      onClose={aoFechar}
      aria-labelledby={`${id}-titulo`}
      className="m-auto w-[min(30rem,calc(100vw-1.5rem))] rounded-[6px] border border-linha bg-superficie p-0 text-tinta shadow-xl backdrop:bg-[#0b1016]/55"
    >
      <form
        ref={formulario}
        // Envio manual: com `action`, o React 19 limpa o formulário mesmo quando a validação falha.
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
        className="p-5 sm:p-6"
      >
        <input type="hidden" name="id" value={idDaHora} />
        <input type="hidden" name="versao" value={h?.versao ?? ""} />
        <div className="flex items-baseline justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-[1.3125rem] font-bold tracking-[-0.01em]">
            {h ? "Editar horas" : "Lançar horas"}
          </h2>
          <button type="button" onClick={fechar} className="text-[0.875rem] text-grafite hover:text-tinta">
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
                onChange={esquecerAviso}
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
                onChange={esquecerAviso}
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

        {emDobro && (
          // O botão fica do lado oposto ao de Lançar: o segundo clique dele não aceita o aviso.
          <div role="alert" className="mt-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.875rem] text-oxido">
            <p>
              {emDobro.origem === "sugestao"
                ? `Já há ${formatarMinutos(emDobro.ja.minutos)} confirmadas do registro nesse dia e projeto.`
                : `Já há ${formatarMinutos(emDobro.ja.minutos)} de cronômetro ou lançadas à mão nesse dia e projeto.`}{" "}
              Se for o mesmo trabalho, vai contar em dobro.
            </p>
            <button type="button" disabled={ocupado} onClick={() => salvar(emDobro.ja)} className="mt-1 ml-auto block min-h-9 px-1 font-semibold underline underline-offset-[3px] disabled:opacity-60">
              Somar mesmo assim
            </button>
          </div>
        )}
        {falhou?.mensagem && (
          <p role="alert" className="mt-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.875rem] text-oxido">
            {falhou.mensagem}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={ocupado} className="rounded-[4px] bg-tinta px-4 py-1.5 font-semibold text-fundo disabled:opacity-60">
            {h ? "Salvar" : "Lançar"}
          </button>
          <button type="button" onClick={fechar} className="rounded-[4px] px-3 py-1.5 text-grafite hover:text-tinta">
            Cancelar
          </button>
          {h && (
            <Alternar aberto={apagando} aoMudar={setApagando} className="ml-auto px-1.5 py-1 text-[0.875rem] text-oxido hover:underline">
              {volta ? "Desfazer decisão" : "Apagar"}
            </Alternar>
          )}
          {h && apagando && (
            <p className="flex basis-full items-center gap-3 text-[0.875rem]">
              <button
                type="button"
                onClick={() => enviar(() => apagarHora(h.id, h.versao))}
                disabled={ocupado}
                className="rounded-[4px] bg-oxido px-2.5 py-1 font-semibold text-fundo disabled:opacity-60"
              >
                {volta ? "Desfazer" : "Apagar de vez"}
              </button>
              {volta ? "A sugestão volta a esperar." : "Não dá para recuperar."}
            </p>
          )}
        </div>
      </form>
    </dialog>
  );
}

function Erro({ texto }: { texto?: string }) {
  return texto ? <p className="mt-1 text-[0.8125rem] text-oxido">{texto}</p> : null;
}
