"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { dataCurta, somarDias } from "@/lib/tarefas/datas";
import { STATUS, type Tarefa } from "@/lib/tarefas/tipos";
import { apagarTarefa, salvarTarefa, type Resposta } from "./acoes";

export type Alvo =
  | { tipo: "nova"; padrao?: { prazo?: string; hora?: string; projeto?: string } }
  | { tipo: "editar"; tarefa: Tarefa };

interface Props {
  alvo: Alvo;
  hoje: string;
  projetos: string[];
  /** A versão de quando o editor abriu, mais o que esta tela mesma moveu. */
  versaoAtual: (t: Tarefa) => string | undefined;
  aoFechar: () => void;
}

const campo = "w-full rounded-[4px] border border-linha bg-fundo px-2.5 py-1.5 text-[0.9375rem]";
const rotulo = "mb-1 block text-[0.8125rem] font-semibold";

/** Criar ou editar uma tarefa, num diálogo modal. */
export function EditorDeTarefa({ alvo, hoje, projetos, versaoAtual, aoFechar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);
  const [estado, salvar, salvando] = useActionState<Resposta | null, FormData>(salvarTarefa, null);
  const t = alvo.tipo === "editar" ? alvo.tarefa : undefined;
  const padrao = alvo.tipo === "nova" ? alvo.padrao : undefined;
  const [prazo, setPrazo] = useState(t?.prazo ?? padrao?.prazo ?? "");
  const [hora, setHora] = useState(t?.hora ?? padrao?.hora ?? "");
  const [confirmando, setConfirmando] = useState(false);
  const [apagando, iniciarApagar] = useTransition();
  const [erroApagar, setErroApagar] = useState<string>();
  const id = useId();
  const erros = estado && !estado.ok ? estado.erros ?? {} : {};
  const mensagem = (estado && !estado.ok && estado.mensagem) || erroApagar;

  useEffect(() => {
    dialogo.current?.showModal();
    // O showModal() leva o foco para o primeiro botão ("Fechar"): digitar um espaço fecharia o diálogo.
    campoTexto.current?.focus();
  }, []);

  useEffect(() => {
    if (estado?.ok) dialogo.current?.close();
  }, [estado]);

  const apagar = () =>
    iniciarApagar(async () => {
      const r = await apagarTarefa(t!.id, versaoAtual(t!));
      if (r.ok) dialogo.current?.close();
      else setErroApagar(r.mensagem);
    });

  const atalhos = [
    { nome: "Hoje", valor: hoje },
    { nome: "Amanhã", valor: somarDias(hoje, 1) },
    { nome: "Sem dia", valor: "" },
  ];

  return (
    <dialog
      ref={dialogo}
      onClose={aoFechar}
      aria-labelledby={`${id}-titulo`}
      className="m-auto w-[min(34rem,calc(100vw-1.5rem))] rounded-[6px] border border-linha bg-superficie p-0 text-tinta shadow-xl backdrop:bg-[#0b1016]/55"
    >
      <form
        // Envio manual: com `action`, o React 19 limpa o formulário mesmo quando a validação falha.
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          // Se a tarefa mudou no meio (o Claude, outra aba), o servidor recusa e avisa.
          dados.set("versao", (t && versaoAtual(t)) ?? "");
          startTransition(() => salvar(dados));
        }}
        className="p-5 sm:p-6"
      >
        {t && <input type="hidden" name="id" value={t.id} />}
        <div className="flex items-baseline justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-[1.3125rem] font-bold tracking-[-0.01em]">
            {t ? "Editar tarefa" : "Nova tarefa"}
          </h2>
          <button
            type="button"
            onClick={() => dialogo.current?.close()}
            className="text-[0.875rem] text-grafite hover:text-tinta"
          >
            Fechar
          </button>
        </div>

        <div className="mt-4">
          <label htmlFor={`${id}-texto`} className={rotulo}>
            O que fazer
          </label>
          <textarea
            id={`${id}-texto`}
            name="texto"
            ref={campoTexto}
            required
            rows={2}
            maxLength={500}
            defaultValue={t?.texto}
            onKeyDown={(e) => {
              // Enter salva; Shift+Enter quebra a linha.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            aria-invalid={Boolean(erros.texto)}
            aria-describedby={erros.texto ? `${id}-erro-texto` : undefined}
            className={`${campo} resize-y leading-snug`}
          />
          <Erro id={`${id}-erro-texto`} texto={erros.texto} />
        </div>

        <fieldset className="mt-4">
          <legend className={rotulo}>Quando</legend>
          <div className="flex flex-wrap items-start gap-3">
            <div>
              <label htmlFor={`${id}-prazo`} className="sr-only">
                Dia
              </label>
              <input
                id={`${id}-prazo`}
                type="date"
                name="prazo"
                value={prazo}
                onChange={(e) => {
                  setPrazo(e.target.value);
                  if (!e.target.value) setHora("");
                }}
                aria-invalid={Boolean(erros.prazo)}
                className={`${campo} w-auto`}
              />
            </div>
            <div>
              <label htmlFor={`${id}-hora`} className="sr-only">
                Horário (opcional)
              </label>
              <input
                id={`${id}-hora`}
                type="time"
                name="hora"
                value={hora}
                disabled={!prazo}
                onChange={(e) => setHora(e.target.value)}
                aria-invalid={Boolean(erros.hora)}
                title={prazo ? "Horário de início (opcional)" : "Escolha o dia antes"}
                className={`${campo} w-auto disabled:opacity-50`}
              />
            </div>
            {hora && (
              <button type="button" onClick={() => setHora("")} className="self-center text-[0.8125rem] text-grafite underline underline-offset-[3px] hover:text-tinta">
                Sem horário
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[0.8125rem]">
            {atalhos.map((a) => (
              <button
                key={a.nome}
                type="button"
                onClick={() => {
                  setPrazo(a.valor);
                  if (!a.valor) setHora("");
                }}
                aria-pressed={prazo === a.valor}
                className={`rounded-[4px] border px-2 py-0.5 ${
                  prazo === a.valor ? "border-tinta bg-tinta text-fundo" : "border-linha hover:border-grafite"
                }`}
              >
                {a.nome}
              </button>
            ))}
            {prazo && prazo !== hoje && prazo !== somarDias(hoje, 1) && (
              <span className="self-center text-grafite">{dataCurta(prazo)}</span>
            )}
          </div>
          <Erro texto={erros.prazo ?? erros.hora} />
        </fieldset>

        <div className="mt-4 grid gap-4 sm:grid-cols-[7rem_1fr]">
          <div>
            <label htmlFor={`${id}-est`} className={rotulo}>
              Estimativa
            </label>
            <input
              id={`${id}-est`}
              name="est"
              defaultValue={t?.est}
              placeholder="1h30"
              inputMode="text"
              autoComplete="off"
              aria-invalid={Boolean(erros.est)}
              className={campo}
            />
          </div>
          <div>
            <label htmlFor={`${id}-projeto`} className={rotulo}>
              Projeto
            </label>
            <input
              id={`${id}-projeto`}
              name="projeto"
              list={`${id}-projetos`}
              defaultValue={t?.projeto ?? padrao?.projeto}
              maxLength={60}
              autoComplete="off"
              aria-invalid={Boolean(erros.projeto)}
              className={campo}
            />
            <datalist id={`${id}-projetos`}>
              {projetos.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
        </div>
        <Erro texto={erros.est ?? erros.projeto} />

        <fieldset className="mt-4">
          <legend className={rotulo}>Prioridade</legend>
          <Opcoes
            nome="prio"
            padrao={t?.prio ?? "media"}
            opcoes={[
              { id: "alta", nome: "alta" },
              { id: "media", nome: "média" },
              { id: "baixa", nome: "baixa" },
            ]}
          />
        </fieldset>

        {t && (
          <fieldset className="mt-4">
            <legend className={rotulo}>Status</legend>
            <Opcoes nome="status" padrao={t.status} opcoes={STATUS} />
          </fieldset>
        )}

        {mensagem && (
          <p role="alert" className="mt-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.875rem] text-oxido">
            {mensagem}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={salvando || apagando}
            className="rounded-[4px] bg-tinta px-4 py-1.5 font-semibold text-fundo disabled:opacity-60"
          >
            {salvando ? "Salvando…" : t ? "Salvar" : "Criar tarefa"}
          </button>
          <button type="button" onClick={() => dialogo.current?.close()} className="rounded-[4px] px-3 py-1.5 text-grafite hover:text-tinta">
            Cancelar
          </button>

          {t && (
            <div className="ml-auto flex items-center gap-2 text-[0.875rem]">
              {confirmando ? (
                <>
                  <span>Apagar de vez?</span>
                  <button
                    type="button"
                    onClick={apagar}
                    disabled={apagando}
                    className="rounded-[4px] bg-oxido px-2.5 py-1 font-semibold text-fundo disabled:opacity-60"
                  >
                    {apagando ? "Apagando…" : "Apagar"}
                  </button>
                  <button type="button" onClick={() => setConfirmando(false)} className="px-1.5 py-1 text-grafite hover:text-tinta">
                    Manter
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmando(true)} className="px-1.5 py-1 text-oxido hover:underline">
                  Apagar
                </button>
              )}
            </div>
          )}
        </div>
      </form>
    </dialog>
  );
}

function Erro({ id, texto }: { id?: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={id} className="mt-1 text-[0.8125rem] text-oxido">
      {texto}
    </p>
  );
}

function Opcoes({ nome, padrao, opcoes }: { nome: string; padrao: string; opcoes: { id: string; nome: string }[] }) {
  return (
    <div className="inline-flex rounded-[4px] border border-linha p-0.5">
      {opcoes.map((o) => (
        <label key={o.id} className="cursor-pointer">
          <input type="radio" name={nome} value={o.id} defaultChecked={o.id === padrao} className="peer sr-only" />
          <span className="block rounded-[3px] px-3 py-1 text-[0.875rem] text-grafite peer-checked:bg-tinta peer-checked:font-semibold peer-checked:text-fundo peer-focus-visible:outline-2 peer-focus-visible:outline-foco">
            {o.nome}
          </span>
        </label>
      ))}
    </div>
  );
}
