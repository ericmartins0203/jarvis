"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAgenda } from "@/components/usar-agenda";
import { useAgora } from "@/components/usar-agora";
import { marcasDoDia } from "@/lib/inicio/anel";
import { proximosDias, resumirDia, type ResumoDoDia } from "@/lib/inicio/resumo";
import { dataPorExtenso, somarDias } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { nomesDeProjetos, SEM_PROJETO } from "@/lib/tarefas/visao";
import { ProvedorDeEdicao, useQuadroEditavel, type Edicao } from "../tarefas/edicao";
import { useAtalhoNova } from "../tarefas/usar-atalho-nova";
import { AnelDoDia, LegendaDoAnel } from "./anel";
import { BlocoDeCarga, BlocoDeDias, BlocoDeEventos, BlocoDeTarefas } from "./blocos";
import { LinhaDeEstado } from "./estado";
import { Moldura, Placa } from "./moldura";
import { Robo } from "./robo";
import { useLinhasQueCabem } from "./usar-linhas";

interface Props {
  tarefas: Tarefa[];
  hoje: string;
  fuso: string;
  /** Quando o servidor leu as tarefas (ISO). */
  lidoEm: string;
  demo: boolean;
}

function frase({ atrasadas, hoje, feitasHoje }: ResumoDoDia) {
  const paraHoje = hoje.length ? `${hoje.length} para hoje` : feitasHoje.length ? "tudo feito por hoje" : "nada para hoje";
  if (!atrasadas.length) return `${paraHoje.charAt(0).toUpperCase()}${paraHoje.slice(1)}, sem atrasos.`;
  return `${atrasadas.length} ${atrasadas.length === 1 ? "atrasada" : "atrasadas"}, ${paraHoje}.`;
}

/** A página inicial: o dia de relance, com o que o JARVIS sabe de verdade. */
export function PainelDoDia({ tarefas: doServidor, hoje, fuso, lidoEm, demo }: Props) {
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
  const marcas = useMemo(() => marcasDoDia(tarefas, agenda, hoje, minuto), [tarefas, agenda, hoje, minuto]);
  const cabem = useLinhasQueCabem();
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
          <header className="flex min-w-0 items-center justify-between gap-x-4 [grid-area:topo]">
            <p className="placa">
              <Placa />
              JARVIS
            </p>
            <div className="ml-auto flex items-center gap-1 text-[0.9375rem]">
              {demo && <span className="mr-1 border border-grafite/50 px-2 py-0.5 text-[0.75rem] whitespace-nowrap text-grafite">demo</span>}
              <nav aria-label="Páginas" className="flex">
                <Link href="/tarefas" className="inline-flex min-h-10 items-center px-2.5 text-grafite hover:text-tinta">Tarefas</Link>
                <Link href="/agenda" className="hidden min-h-10 items-center px-2.5 text-grafite hover:text-tinta sm:inline-flex">Agenda</Link>
              </nav>
              <button
                type="button"
                onClick={novaParaHoje}
                title="Nova tarefa (atalho: n)"
                className="botao-hud min-h-10 px-4 font-semibold whitespace-nowrap"
              >
                Nova tarefa
              </button>
            </div>
          </header>

          <div className="self-center [grid-area:titulo]">
            <h1 className="text-[1.75rem] leading-[1.1] font-bold tracking-[-0.015em] text-balance sm:text-[2rem] lg:text-[1.375rem] lg:whitespace-nowrap">
              {dataPorExtenso(hoje)}
            </h1>
            <p className={`mt-1.5 lg:mt-0 lg:text-[0.9375rem] ${alerta ? "text-oxido" : "text-grafite"}`}>{frase(resumo)}</p>
          </div>

          {aviso && (
            <p role="alert" className="flex items-baseline justify-between gap-4 border border-oxido/60 bg-fundo px-3 py-2 text-[0.9375rem] text-oxido [grid-area:aviso]">
              {aviso}
              <button type="button" onClick={limparAviso} className="-my-2 min-h-10 px-2 text-[0.8125rem] text-grafite hover:text-tinta">
                Fechar
              </button>
            </p>
          )}

          <div className="min-w-0 [grid-area:tarefas]">
            <BlocoDeTarefas resumo={resumo} hoje={hoje} cabem={cabem} aoCriar={novaParaHoje} />
          </div>
          {!semRobo && (
            <div className={`area-robo ${alerta ? "em-alerta" : ""}`}>
              <div className="quadro">
                <Robo estado={alerta ? "alerta" : "calma"} pausado={Boolean(editor)} aoFalhar={() => setSemRobo(true)} />
              </div>
            </div>
          )}
          <section aria-label="O dia em 24 horas" className="area-anel">
            <div className="quadro">
              <AnelDoDia marcas={marcas} agora={agora?.min ?? null} aoAbrir={abrirTarefa} />
            </div>
            <div className="legenda">
              <LegendaDoAnel />
            </div>
          </section>
          <div className="moldura-lado flex min-w-0 flex-col gap-3 [grid-area:lado]">
            <BlocoDeEventos agenda={agenda} agora={agora} hoje={hoje} />
            <BlocoDeCarga resumo={resumo} />
          </div>
          <div className="min-w-0 [grid-area:dias]">
            <BlocoDeDias dias={dias} />
          </div>
          <LinhaDeEstado agora={agora?.min ?? null} agenda={agenda} lidoEm={lidoEm} fuso={fuso} />
        </main>
        {editor}
      </div>
    </ProvedorDeEdicao>
  );
}
