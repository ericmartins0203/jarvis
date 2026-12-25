"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAgenda } from "@/components/usar-agenda";
import { useAgora } from "@/components/usar-agora";
import { proximosDias, resumirDia, type ResumoDoDia } from "@/lib/inicio/resumo";
import { dataPorExtenso, somarDias } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { nomesDeProjetos, SEM_PROJETO } from "@/lib/tarefas/visao";
import { ProvedorDeEdicao, useQuadroEditavel, type Edicao } from "../tarefas/edicao";
import { useAtalhoNova } from "../tarefas/usar-atalho-nova";
import { BlocoDeCarga, BlocoDeDias, BlocoDeEventos, BlocoDeTarefas } from "./blocos";
import { Robo } from "./robo";

interface Props {
  tarefas: Tarefa[];
  hoje: string;
  fuso: string;
  demo: boolean;
}

function frase({ atrasadas, hoje, feitasHoje }: ResumoDoDia) {
  const paraHoje = hoje.length ? `${hoje.length} para hoje` : feitasHoje.length ? "tudo feito por hoje" : "nada para hoje";
  if (!atrasadas.length) return `${paraHoje.charAt(0).toUpperCase()}${paraHoje.slice(1)}, sem atrasos.`;
  return `${atrasadas.length} ${atrasadas.length === 1 ? "atrasada" : "atrasadas"}, ${paraHoje}.`;
}

/** A página inicial: o dia de relance, com o que o JARVIS sabe de verdade. */
export function PainelDoDia({ tarefas: doServidor, hoje, fuso, demo }: Props) {
  const router = useRouter();
  const agora = useAgora(fuso);
  const projetos = useMemo(() => nomesDeProjetos(doServidor).filter((p) => p !== SEM_PROJETO), [doServidor]);
  const { tarefas, edicao, editor, aviso, limparAviso } = useQuadroEditavel(doServidor, hoje, projetos);
  const intervalo = useMemo(() => ({ de: hoje, ate: somarDias(hoje, 7) }), [hoje]);
  const { agenda } = useAgenda(intervalo);
  const [semRobo, setSemRobo] = useState(false);

  const resumo = useMemo(() => resumirDia(tarefas, agenda, hoje), [tarefas, agenda, hoje]);
  const dias = useMemo(() => proximosDias(tarefas, agenda, hoje), [tarefas, agenda, hoje]);
  // Concluir tira a linha da lista e o foco sumiria com ela: vai para a vizinha, ou para o título.
  const foco = useRef<{ lista: string; posicao: number } | null>(null);
  const edicaoDaHome = useMemo<Edicao>(
    () => ({
      ...edicao,
      alternar(t) {
        const li = document.activeElement?.closest("li");
        const lista = li?.closest("section")?.getAttribute("aria-labelledby");
        if (li && lista) foco.current = { lista, posicao: [...li.parentElement!.children].indexOf(li) };
        edicao.alternar(t);
      },
    }),
    [edicao],
  );
  useEffect(() => {
    const f = foco.current;
    if (!f) return;
    foco.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const botoes = document.querySelectorAll<HTMLElement>(`section[aria-labelledby="${f.lista}"] > ul > li > button`);
    const destino = botoes[Math.min(f.posicao, botoes.length - 1)] ?? document.getElementById("hoje");
    destino?.focus({ preventScroll: true });
  }, [tarefas]);

  const novaParaHoje = () => edicao.nova({ prazo: hoje });
  useAtalhoNova(novaParaHoje);

  // Virou o dia com a página aberta: relê as tarefas com o novo "hoje".
  const virou = Boolean(agora && agora.dia !== hoje);
  useEffect(() => {
    if (virou) router.refresh();
  }, [virou, agora?.min, router]);

  return (
    <ProvedorDeEdicao valor={edicaoDaHome}>
      <div className="tema-escuro min-h-dvh bg-fundo text-tinta">
        <main className="mx-auto max-w-[82rem] px-4 pt-5 pb-16 sm:px-8 sm:pt-8">
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="text-[0.9375rem] font-extrabold tracking-[0.02em]">JARVIS</p>
            <div className="flex items-center gap-1 text-[0.9375rem] sm:gap-2">
              {demo && (
                <span className="mr-1 rounded-[3px] border border-grafite/50 px-2 py-0.5 text-[0.75rem] whitespace-nowrap text-grafite">demo</span>
              )}
              <nav aria-label="Páginas" className="flex">
                <Link href="/tarefas" className="inline-flex min-h-10 items-center px-2 text-grafite hover:text-tinta sm:px-3">Tarefas</Link>
                <Link href="/agenda" className="hidden min-h-10 items-center px-3 text-grafite hover:text-tinta sm:inline-flex">Agenda</Link>
              </nav>
              <button
                type="button"
                onClick={novaParaHoje}
                title="Nova tarefa (atalho: n)"
                className="min-h-10 rounded-[4px] bg-tinta px-3.5 font-semibold whitespace-nowrap text-fundo"
              >
                Nova tarefa
              </button>
            </div>
          </header>

          {aviso && (
            <p role="alert" className="mt-4 flex items-baseline justify-between gap-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.9375rem] text-oxido">
              {aviso}
              <button type="button" onClick={limparAviso} className="-my-2 min-h-10 px-2 text-[0.8125rem] text-grafite hover:text-tinta">
                Fechar
              </button>
            </p>
          )}

          <div className={`grade-inicio mt-6 sm:mt-10 ${semRobo ? "sem-robo" : ""}`}>
            <div className="self-center [grid-area:titulo] lg:self-start">
              <h1 className="text-[2rem] leading-[1.05] font-extrabold tracking-[-0.025em] text-balance sm:text-[2.75rem]">
                {dataPorExtenso(hoje)}
              </h1>
              <p className={`mt-2.5 text-[1.0625rem] ${resumo.atrasadas.length ? "text-oxido" : "text-grafite"}`}>{frase(resumo)}</p>
            </div>
            <div className="min-w-0 [grid-area:tarefas]">
              <BlocoDeTarefas resumo={resumo} hoje={hoje} aoCriar={novaParaHoje} />
            </div>
            {!semRobo && (
              <div className="area-robo [grid-area:robo]">
                <Robo
                  estado={resumo.atrasadas.length ? "alerta" : "calma"}
                  pausado={Boolean(editor)}
                  aoFalhar={() => setSemRobo(true)}
                />
              </div>
            )}
            <div className="min-w-0 space-y-4 [grid-area:lado]">
              <BlocoDeEventos agenda={agenda} agora={agora} hoje={hoje} />
              <BlocoDeCarga resumo={resumo} />
            </div>
            <div className="min-w-0 [grid-area:dias]">
              <BlocoDeDias dias={dias} />
            </div>
          </div>
          <footer className="mt-6 flex flex-wrap items-center gap-x-5 text-[0.8125rem] text-grafite">
            <Link href="/agenda" className="inline-flex min-h-10 items-center underline underline-offset-[3px] hover:text-tinta">
              Google Agenda
            </Link>
            {demo && <p>Demo: tarefas e eventos são fictícios.</p>}
          </footer>
        </main>
        {editor}
      </div>
    </ProvedorDeEdicao>
  );
}
