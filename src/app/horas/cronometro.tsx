"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Cronometro } from "@/lib/horas/tipos";
import { hojeNoFuso, prazoRelativo } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { comecar, descartarCronometro, parar, type Resposta } from "./acoes";
import { Alternar, useFocoNoLugar } from "./duplo-clique";
import type { Executar } from "./quadro";

const cheio = "min-h-10 rounded-[4px] bg-tinta px-4 font-semibold text-fundo disabled:opacity-60";
const discreto = "min-h-10 rounded-[4px] px-2 text-grafite hover:text-tinta disabled:opacity-60";

interface Props {
  cronometro: Cronometro | null;
  projetos: string[];
  hoje: string;
  fuso: string;
  ocupado: boolean;
  executar: Executar;
}

/** Um cronômetro por vez. Quem conta é o começo guardado no banco: a página pode fechar. */
export function PainelDoCronometro({ cronometro, executar, ...resto }: Props) {
  // Começar e parar trocam tudo aqui dentro, e o foco se perderia com o botão. Vai para o
  // painel, não para o botão novo: senão dois Enter começariam e parariam.
  const [painel, focarNoPainel] = useFocoNoLugar<HTMLElement>();
  const comFoco: Executar = (acao, depois) =>
    executar(acao, (r) => {
      depois?.(r);
      if (r.ok) focarNoPainel();
    });
  return (
    <section ref={painel} tabIndex={-1} aria-label="Cronômetro" className="mt-6 rounded-[4px] border border-linha bg-superficie px-4 py-3">
      {cronometro ? <Correndo key={cronometro.inicio} c={cronometro} executar={comFoco} {...resto} /> : <Parado executar={comFoco} {...resto} />}
    </section>
  );
}

function Parado({ projetos, ocupado, executar }: Omit<Props, "cronometro">) {
  const id = useId();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const projeto = String(new FormData(e.currentTarget).get("projeto") ?? "");
        void executar(() => comecar(projeto));
      }}
      className="flex flex-wrap items-center gap-3 text-[0.9375rem]"
    >
      <label htmlFor={id} className="basis-full font-semibold sm:basis-auto">
        Cronômetro
      </label>
      <input
        id={id}
        name="projeto"
        list={`${id}-projetos`}
        required
        maxLength={120}
        placeholder="Em qual projeto?"
        autoComplete="off"
        className="min-h-10 min-w-0 flex-1 basis-[10rem] rounded-[4px] border border-linha bg-fundo px-2.5 placeholder:text-grafite sm:max-w-[20rem]"
      />
      <datalist id={`${id}-projetos`}>
        {projetos.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <button type="submit" disabled={ocupado} className={cheio}>
        Começar
      </button>
    </form>
  );
}

const relogio = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");

function Correndo({ c, hoje, fuso, ocupado, executar }: { c: Cronometro } & Omit<Props, "cronometro" | "projetos">) {
  const [segundos, setSegundos] = useState<number | null>(null);
  const [descartando, setDescartando] = useState(false);
  const [conferir, setConferir] = useState<number>();
  useEffect(() => {
    const ler = () => setSegundos(Math.max(0, Math.floor((Date.now() - Date.parse(c.inicio)) / 1000)));
    ler();
    const id = setInterval(ler, 1000);
    return () => clearInterval(id);
  }, [c.inicio]);

  const comeco = new Date(c.inicio);
  const dia = hojeNoFuso(fuso, comeco);
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(comeco);
  const desde = dia === hoje ? `desde ${hora}` : `desde ${prazoRelativo(dia, hoje)}, ${hora}`;

  const pararAgora = () => executar(() => parar(c.inicio), (r) => setConferir(r.ok ? undefined : r.conferir));
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.9375rem]">
      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-oxido" />
      <span className="min-w-0 flex-1 basis-[9rem]">
        <strong className="wrap-anywhere">{c.projeto}</strong>
        <span className="block text-[0.8125rem] text-grafite">{desde}</span>
      </span>
      <span role="timer" className="text-[1.5rem] font-bold tabular-nums">
        {segundos === null ? "--:--:--" : relogio(segundos)}
      </span>
      <span className="flex items-center gap-2">
        <button type="button" disabled={ocupado} onClick={pararAgora} className={cheio}>
          Parar
        </button>
        <Alternar aberto={descartando} aoMudar={setDescartando} className={`${discreto} text-[0.875rem]`}>
          Descartar
        </Alternar>
      </span>
      {descartando && (
        <span className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2 text-[0.875rem] sm:justify-end">
          Parar sem gravar nada?
          <button type="button" disabled={ocupado} onClick={() => executar(() => descartarCronometro(c.inicio))} className="min-h-9 rounded-[4px] bg-oxido px-3 font-semibold text-fundo disabled:opacity-60">
            Descartar o tempo
          </button>
        </span>
      )}
      {conferir !== undefined && (
        <Conferir c={c} minutos={conferir} desde={desde} ocupado={ocupado} executar={executar} aoFechar={() => setConferir(undefined)} />
      )}
    </div>
  );
}

/** Correu mais de 12 h: provavelmente ficou esquecido. O campo abre vazio: o segundo Enter de um "Parar" não grava tudo. */
function Conferir({ c, minutos, desde, ocupado, executar, aoFechar }: {
  c: Cronometro;
  minutos: number;
  desde: string;
  ocupado: boolean;
  executar: Executar;
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [resposta, setResposta] = useState<Resposta>();
  const id = useId();
  useEffect(() => {
    dialogo.current?.showModal();
    dialogo.current?.querySelector("input")?.focus();
  }, []);
  // Deu certo ou não existe mais: a tela relê e este diálogo sai junto com o cronômetro.
  const erro = resposta && !resposta.ok ? resposta.erros?.duracao ?? resposta.mensagem : undefined;
  return (
    <dialog
      ref={dialogo}
      onClose={aoFechar}
      aria-labelledby={`${id}-titulo`}
      className="m-auto w-[min(30rem,calc(100vw-1.5rem))] rounded-[6px] border border-linha bg-superficie p-5 text-tinta shadow-xl backdrop:bg-[#0b1016]/55 sm:p-6"
    >
      <h2 id={`${id}-titulo`} className="text-[1.3125rem] font-bold tracking-[-0.01em]">
        {formatarMinutos(minutos)} é tudo trabalho?
      </h2>
      <p className="mt-2 text-[0.9375rem] leading-snug">
        O cronômetro de <strong className="wrap-anywhere">{c.projeto}</strong> está correndo {desde}. Diga quanto desse tempo gravar, contado do começo.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const duracao = String(new FormData(e.currentTarget).get("duracao") ?? "");
          setResposta(await executar(() => parar(c.inicio, duracao)));
        }}
        className="mt-4"
      >
        <label htmlFor={id} className="mb-1 block text-[0.8125rem] font-semibold">
          Tempo de trabalho
        </label>
        <input id={id} name="duracao" required placeholder={formatarMinutos(minutos)} autoComplete="off" aria-invalid={Boolean(erro)} aria-describedby={erro ? `${id}-erro` : undefined} className="w-32 rounded-[4px] border border-linha bg-fundo px-2.5 py-1.5 placeholder:text-grafite" />
        {erro && <p id={`${id}-erro`} role="alert" className="mt-1 text-[0.8125rem] text-oxido">{erro}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2 text-[0.9375rem]">
          <button type="submit" disabled={ocupado} className={cheio}>
            Gravar e parar
          </button>
          <button type="button" onClick={() => dialogo.current?.close()} className={discreto}>
            Deixar correndo
          </button>
        </div>
      </form>
    </dialog>
  );
}
