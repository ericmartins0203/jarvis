"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAgenda } from "@/components/usar-agenda";
import { useAgora } from "@/components/usar-agora";
import type { ResumoDeHoras } from "@/lib/horas/visao";
import { angulo, marcasDoDia } from "@/lib/inicio/anel";
import { agendaTemDados, oQueCabe, proximosDias, resumirDia, type ResumoDoDia } from "@/lib/inicio/resumo";
import { dataPorExtenso, somarDias } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { nomesDeProjetos, SEM_PROJETO } from "@/lib/tarefas/visao";
import { ProvedorDeEdicao, useQuadroEditavel, type Edicao } from "../tarefas/edicao";
import { useAtalhoNova } from "../tarefas/usar-atalho-nova";
import { AnelDoDia, LegendaDoAnel } from "./anel";
import { BlocoDeCarga, BlocoDeDias, BlocoDeEventos, BlocoDeHoras, BlocoDeTarefas } from "./blocos";
import { LinhaDeEstado } from "./estado";
import { Ligacoes, Moldura, Placa } from "./moldura";
import { Robo } from "./robo";
import { useAlturaDaJanela } from "./usar-altura";

interface Props {
  tarefas: Tarefa[];
  hoje: string;
  fuso: string;
  /** Quando o servidor leu as tarefas (ISO). */
  lidoEm: string;
  demo: boolean;
  /** null = sem registro e sem horas: o painel não aparece. */
  horas: ResumoDeHoras | null;
}

function frase({ atrasadas, hoje, feitasHoje }: ResumoDoDia) {
  const paraHoje = hoje.length ? `${hoje.length} para hoje` : feitasHoje.length ? "tudo feito por hoje" : "nada para hoje";
  if (!atrasadas.length) return `${paraHoje.charAt(0).toUpperCase()}${paraHoje.slice(1)}, sem atrasos.`;
  return `${atrasadas.length} ${atrasadas.length === 1 ? "atrasada" : "atrasadas"}, ${paraHoje}.`;
}

/** A página inicial: o dia de relance, com o que o JARVIS sabe de verdade. */
export function PainelDoDia({ tarefas: doServidor, hoje, fuso, lidoEm, demo, horas }: Props) {
  const router = useRouter();
  const agora = useAgora(fuso);
  const projetos = useMemo(() => nomesDeProjetos(doServidor).filter((p) => p !== SEM_PROJETO), [doServidor]);
  const { tarefas, edicao, editor, aviso, limparAviso } = useQuadroEditavel(doServidor, hoje, projetos);
  const intervalo = useMemo(() => ({ de: hoje, ate: somarDias(hoje, 7) }), [hoje]);
  const { agenda } = useAgenda(intervalo);
  const [semRobo, setSemRobo] = useState(false);

  const resumo = useMemo(() => resumirDia(tarefas, agenda, hoje), [tarefas, agenda, hoje]);
  const dias = useMemo(() => proximosDias(tarefas, agenda, hoje), [tarefas, agenda, hoje]);
  const minuto = agora?.dia === hoje ? agora.min : null;
  const anel = useMemo(() => marcasDoDia(tarefas, agenda, hoje, minuto), [tarefas, agenda, hoje, minuto]);
  const janela = useAlturaDaJanela();
  const cabem = oQueCabe(janela, {
    atrasadas: resumo.atrasadas.length,
    hoje: resumo.hoje.length,
    concluidas: resumo.feitasHoje.length > 0,
    barras: 1 + Number(resumo.agendaMin !== null) + Number(resumo.atrasadas.length > 0),
    notaDaCarga: resumo.hojeSemEstimativa + resumo.atrasadasSemEstimativa > 0,
    avisoDaAgenda: agendaTemDados(agenda) && (agenda.desatualizada || agenda.incompleta),
    horas: horas !== null,
  });
  const abrirTarefa = (id: string) => {
    const t = tarefas.find((x) => x.id === id);
    if (t) edicao.editar(t);
  };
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

  const alerta = resumo.atrasadas.length > 0;
  return (
    <ProvedorDeEdicao valor={edicaoDaHome}>
      <div className="tema-escuro hud text-tinta">
        <main className={`grade-inicio ${semRobo ? "sem-robo" : ""}`}>
          <Moldura />
          <Ligacoes chave={`${alerta} ${agenda?.estado} ${horas !== null}`} agora={minuto === null ? null : angulo(minuto)} />
          <header className="flex min-w-0 items-center justify-between gap-x-3 [grid-area:topo]">
            <p className="placa">
              <Placa />
              JARVIS
            </p>
            <div className="ml-auto flex items-center gap-0.5 text-[0.9375rem] sm:gap-1">
              {demo && <span className="mr-1 border max-[28rem]:hidden border-grafite/50 px-1.5 py-0.5 text-[0.75rem] whitespace-nowrap text-grafite sm:px-2">demo</span>}
              <nav aria-label="Páginas" className="flex">
                <Link href="/tarefas" className="inline-flex min-h-10 items-center px-2 text-grafite hover:text-tinta sm:px-2.5">Tarefas</Link>
                <Link href="/horas" className="inline-flex min-h-10 items-center px-2 text-grafite hover:text-tinta sm:px-2.5">Horas</Link>
                <Link href="/agenda" className="hidden min-h-10 items-center px-2.5 text-grafite hover:text-tinta sm:inline-flex">Agenda</Link>
              </nav>
              <button
                type="button"
                onClick={novaParaHoje}
                title="Nova tarefa (atalho: n)"
                className="botao-hud min-h-10 px-3 font-semibold whitespace-nowrap sm:px-4"
              >
                Nova<span className="max-[24rem]:sr-only"> tarefa</span>
              </button>
            </div>
          </header>

          <div className="self-center [grid-area:titulo]">
            <h1 className="text-[1.75rem] leading-[1.1] font-bold tracking-[-0.015em] text-balance sm:text-[2rem] lg:text-[1.375rem] lg:whitespace-nowrap">
              {dataPorExtenso(hoje)}
            </h1>
            <p className={`mt-1.5 lg:mt-0 lg:text-[0.9375rem] ${alerta ? "text-oxido" : "text-grafite"}`}>{frase(resumo)}</p>
          </div>

          <div className="min-w-0 [grid-area:tarefas]">
            <BlocoDeTarefas resumo={resumo} hoje={hoje} cabem={cabem} aoCriar={novaParaHoje} />
          </div>
          <div className="palco">
            <div className="palco-preso">
              {!semRobo && (
                <div className={`area-robo ${alerta ? "em-alerta" : ""}`}>
                  <div className="quadro">
                    <Robo estado={alerta ? "alerta" : "calma"} pausado={Boolean(editor)} aoFalhar={() => setSemRobo(true)} />
                  </div>
                </div>
              )}
              <section aria-label="O dia em 24 horas" className="area-anel">
                <div className="quadro">
                  <AnelDoDia marcas={anel.marcas} grupos={anel.grupos} agora={agora?.min ?? null} aoAbrir={abrirTarefa} />
                </div>
                <div className="legenda">
                  <LegendaDoAnel passou={anel.marcas.some((m) => m.tipo === "tarefa" && m.estado === "passou")} />
                </div>
              </section>
            </div>
          </div>
          <div className="moldura-lado flex min-w-0 flex-col gap-3 [grid-area:lado]">
            <BlocoDeEventos agenda={agenda} agora={agora} hoje={hoje} limite={cabem.eventos} />
            <BlocoDeCarga resumo={resumo} />
            {horas && <BlocoDeHoras horas={horas} agora={agora} />}
          </div>
          <div className="min-w-0 [grid-area:dias]">
            <BlocoDeDias dias={dias} />
          </div>
          <LinhaDeEstado agora={agora?.min ?? null} agenda={agenda} lidoEm={lidoEm} fuso={fuso} />
        </main>
        {/* Preso à janela: a página pode estar rolada quando a gravação falha. */}
        {aviso && (
          <p role="alert" className="fixed inset-x-4 top-3 z-20 mx-auto flex max-w-[34rem] items-center justify-between gap-4 border border-oxido bg-fundo py-1 pr-1 pl-4 text-[0.9375rem] text-oxido lg:top-[4.5rem]">
            {aviso}
            <button type="button" onClick={limparAviso} className="min-h-10 shrink-0 px-3 text-[0.8125rem] text-grafite hover:text-tinta">
              Fechar
            </button>
          </p>
        )}
        {editor}
      </div>
    </ProvedorDeEdicao>
  );
}
