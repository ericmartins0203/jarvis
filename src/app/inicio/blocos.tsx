"use client";

import Link from "next/link";
import type { Evento, RespostaAgenda } from "@/lib/agenda/tipos";
import type { ResumoDeHoras } from "@/lib/horas/visao";
import { agendaTemDados, proximosEventos, type Cabem, type ProximoDia, type ResumoDoDia } from "@/lib/inicio/resumo";
import { dataCurta, dataPorExtenso, diasEntre, minutosDaHora, nomeCurtoDoDia, prazoRelativo } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { LinhaTarefa } from "../tarefas/linha-tarefa";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const linkDiscreto = "inline-flex min-h-10 items-center text-[0.9375rem] text-grafite underline underline-offset-[3px] hover:text-tinta";

/** Um painel do HUD: moldura chanfrada e o título com um fio até a borda. */
export function Painel({ id, titulo, detalhe, tom, children }: {
  id: string;
  titulo: string;
  detalhe?: React.ReactNode;
  tom?: "oxido";
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`moldura ${tom === "oxido" ? "moldura-oxido" : ""}`}>
      <h2 id={id} tabIndex={-1} className={`titulo-painel ${tom === "oxido" ? "text-oxido" : ""}`}>
        <span>{titulo}</span>
        {detalhe && <span className={`order-1 text-[1.0625rem] tabular-nums ${tom === "oxido" ? "" : "text-tinta"}`}>{detalhe}</span>}
      </h2>
      {children}
    </section>
  );
}

function Lista({ tarefas, hoje, semPrazo }: { tarefas: Tarefa[]; hoje: string; semPrazo?: boolean }) {
  return (
    <ul className="lista-hud divide-y divide-linha/70">
      {tarefas.map((t) => (
        <LinhaTarefa key={t.id} t={t} hoje={hoje} semPrazo={semPrazo} cortada />
      ))}
    </ul>
  );
}

export function BlocoDeTarefas({ resumo, hoje, cabem: linhas, aoCriar }: {
  resumo: ResumoDoDia;
  hoje: string;
  cabem: Cabem;
  aoCriar: () => void;
}) {
  const { atrasadas, hoje: deHoje, feitasHoje } = resumo;
  return (
    <div className="moldura-tarefas flex flex-col gap-3">
      {atrasadas.length > 0 && (
        <Painel id="atrasadas" titulo="Atrasadas" detalhe={atrasadas.length} tom="oxido">
          <Lista tarefas={atrasadas.slice(0, linhas.atrasadas)} hoje={hoje} />
          {atrasadas.length > linhas.atrasadas && (
            <Link href="/tarefas?dia=atrasadas" className={linkDiscreto}>
              Ver as {atrasadas.length}
            </Link>
          )}
        </Painel>
      )}
      <Painel id="hoje" titulo="Hoje" detalhe={deHoje.length || undefined}>
        {deHoje.length > 0 ? (
          <>
            <Lista tarefas={deHoje.slice(0, linhas.hoje)} hoje={hoje} semPrazo />
            {deHoje.length > linhas.hoje && (
              <Link href={`/tarefas?dia=${hoje}`} className={`${linkDiscreto} mr-5`}>
                Ver as {deHoje.length}
              </Link>
            )}
          </>
        ) : (
          <p className="mt-2 text-grafite">{feitasHoje.length ? "Tudo feito por hoje." : "Nada para hoje."}</p>
        )}
        <button type="button" onClick={aoCriar} className={linkDiscreto}>
          Adicionar tarefa para hoje
        </button>
        {feitasHoje.length > 0 && (
          <details className="border-t border-linha/70">
            <summary className="cursor-pointer py-2.5 text-[0.9375rem] text-grafite hover:text-tinta">
              {plural(feitasHoje.length, "concluída", "concluídas")} hoje
            </summary>
            <Lista tarefas={feitasHoje} hoje={hoje} semPrazo />
          </details>
        )}
      </Painel>
    </div>
  );
}

function quando(e: Evento, hoje: string, min: number): { dia?: string; hora: string; agora: boolean } {
  const comecou = e.inicio < hoje || (e.inicio === hoje && (!e.horaInicio || minutosDaHora(e.horaInicio) <= min));
  const dia = e.inicio <= hoje ? undefined : prazoRelativo(e.inicio, hoje);
  if (e.diaInteiro || !e.horaInicio) return { dia, hora: e.fim > e.inicio ? `até ${prazoRelativo(e.fim, hoje)}` : "dia inteiro", agora: false };
  if (comecou) return { hora: e.fim > hoje ? `até ${prazoRelativo(e.fim, hoje)} ${e.horaFim}` : `até ${e.horaFim}`, agora: true };
  // Vários dias (não só virar a noite): diz também quando acaba.
  const longo = diasEntre(e.inicio, e.fim) > 1;
  return { dia, hora: longo ? `${e.horaInicio} até ${dataCurta(e.fim)}` : e.horaInicio, agora: false };
}

export function BlocoDeEventos({ agenda, agora, hoje, limite }: {
  agenda: RespostaAgenda | null;
  agora: { dia: string; min: number } | null;
  hoje: string;
  limite: number;
}) {
  if (agenda?.estado === "nao-configurada") return null;
  let corpo: React.ReactNode;
  if (!agenda || !agora) {
    corpo = <p className="mt-2 text-grafite">Lendo a agenda…</p>;
  } else if (agenda.estado === "desconectada") {
    corpo = <Link href="/agenda" className={linkDiscreto}>Conectar o Google Agenda</Link>;
  } else if (agenda.estado === "expirada") {
    corpo = (
      <p className="mt-2 text-grafite">
        A conexão com o Google expirou. <Link href="/agenda" className={linkDiscreto}>Reconectar</Link>
      </p>
    );
  } else if (!agendaTemDados(agenda)) {
    corpo = <p className="mt-2 text-grafite">A agenda não respondeu.</p>;
  } else {
    const eventos = proximosEventos(agenda.eventos, agora, limite);
    corpo = eventos.length ? (
      <ul className="divide-y divide-linha/70">
        {eventos.map((e) => {
          const q = quando(e, hoje, agora.min);
          return (
            <li key={e.id} className="grid grid-cols-[6rem_1fr] gap-3 py-2 text-[0.9375rem] leading-snug lg:grid-cols-[5.25rem_1fr] lg:py-[0.3125rem] lg:text-[0.875rem]">
              <span className={`${q.agora ? "font-semibold text-sinal" : "text-grafite"}`}>
                {q.dia && <span className="block">{q.dia}</span>}
                {q.hora}
              </span>
              <span className="min-w-0">
                <span title={e.titulo} className="line-clamp-2 wrap-anywhere lg:block lg:truncate">{e.titulo}</span>
                {q.agora && <span className="block text-[0.8125rem] text-sinal">acontecendo agora</span>}
              </span>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="mt-2 text-grafite">Nenhum evento nos próximos 7 dias.</p>
    );
    if (agenda.incompleta) {
      corpo = (
        <>
          {corpo}
          <p className="mt-1 text-[0.8125rem] text-grafite">Há eventos demais nestes dias: alguns não aparecem.</p>
        </>
      );
    }
    if (agenda.desatualizada) {
      corpo = (
        <>
          {corpo}
          <p className="mt-1 text-[0.8125rem] text-grafite">O Google não respondeu agora; estes são os últimos dados.</p>
        </>
      );
    }
  }
  return (
    <Painel id="eventos" titulo="Próximos eventos">
      {corpo}
    </Painel>
  );
}

export function BlocoDeCarga({ resumo }: { resumo: ResumoDoDia }) {
  // Tarefas sem nenhuma estimativa não são "0h": é tempo que não se sabe.
  const soSem = (lista: Tarefa[], sem: number) => lista.length > 0 && sem === lista.length;
  const faltam = [
    resumo.hojeSemEstimativa ? `${resumo.hojeSemEstimativa} de hoje` : "",
    resumo.atrasadasSemEstimativa ? plural(resumo.atrasadasSemEstimativa, "atrasada", "atrasadas") : "",
  ].filter(Boolean);
  const linhas = [
    { nome: "Tarefas de hoje", min: resumo.estHojeMin, semNada: soSem(resumo.hoje, resumo.hojeSemEstimativa), cor: "bg-robo" },
    ...(resumo.agendaMin === null ? [] : [{ nome: "Agenda de hoje", min: resumo.agendaMin, semNada: false, cor: "bg-sinal" }]),
    ...(resumo.atrasadas.length ? [{ nome: "Atrasadas", min: resumo.estAtrasadasMin, semNada: soSem(resumo.atrasadas, resumo.atrasadasSemEstimativa), cor: "bg-oxido" }] : []),
  ];
  const maior = Math.max(1, ...linhas.map((l) => l.min));
  return (
    <Painel id="carga" titulo="Carga de hoje">
      <dl className="mt-1 space-y-2.5 lg:space-y-1.5">
        {linhas.map((l) => (
          <div key={l.nome}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[0.9375rem] text-grafite lg:text-[0.875rem]">{l.nome}</dt>
              {l.semNada ? (
                <dd className="text-[0.9375rem]">sem estimativa</dd>
              ) : (
                <dd className="text-[1.1875rem] leading-tight font-bold tabular-nums">{l.min ? formatarMinutos(l.min) : "0h"}</dd>
              )}
            </div>
            <div aria-hidden className="regua mt-1">
              <div className={`h-full ${l.cor}`} style={{ width: `${(l.min / maior) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      {faltam.length > 0 && <p className="mt-2 text-[0.8125rem] text-grafite">Sem estimativa: {faltam.join(" e ")}.</p>}
    </Painel>
  );
}

/** As horas confirmadas da semana. Sempre duas linhas: a altura está em ALTURA.horas (resumo.ts). */
export function BlocoDeHoras({ horas, agora }: { horas: ResumoDeHoras; agora: { dia: string; min: number } | null }) {
  const { total, projetos, esperando, semanaEsperando, cronometro, registroFalhou } = horas;
  const porProjeto = projetos.map((p) => `${p.projeto} ${formatarMinutos(p.minutos)}`).join(" · ");
  const correndo = cronometro && agora && Math.max(0, Math.floor((Date.now() - Date.parse(cronometro.inicio)) / 60_000));
  const esperam = cronometro ? (esperando === 1 ? "1 espera" : `${esperando} esperam`) : plural(esperando, "sugestão espera", "sugestões esperam");
  return (
    <Painel id="horas" titulo="Horas da semana" detalhe={total ? formatarMinutos(total) : "0h"}>
      <p title={porProjeto} className="mt-1 truncate text-[0.9375rem] text-grafite lg:mt-0 lg:text-[0.875rem] lg:leading-[1.375rem]">
        {porProjeto || "Nada confirmado ainda."}
      </p>
      <p className="flex min-w-0 items-center justify-between gap-3 text-[0.9375rem] lg:h-[1.375rem] lg:text-[0.875rem]">
        {cronometro && (
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-robo" />
            <span className="truncate" title={cronometro.projeto}>
              <span className="sr-only">Cronômetro correndo: </span>
              {cronometro.projeto}
            </span>
            {correndo !== null && <strong className="tabular-nums">{formatarMinutos(correndo)}</strong>}
          </span>
        )}
        <Link
          href={esperando && semanaEsperando ? `/horas?semana=${semanaEsperando}` : "/horas"}
          className="inline-flex min-h-10 shrink-0 items-center text-grafite underline underline-offset-[3px] hover:text-tinta lg:min-h-0"
        >
          {esperando ? esperam : registroFalhou ? "O registro não abriu" : "Ver as horas"}
        </Link>
      </p>
    </Painel>
  );
}

export function BlocoDeDias({ dias }: { dias: ProximoDia[] }) {
  const maior = Math.max(240, ...dias.map((d) => d.estMin));
  return (
    <Painel id="dias" titulo="Próximos dias">
      <ul className="grid sm:grid-cols-7">
        {dias.map((d) => {
          const partes = [
            d.tarefas ? plural(d.tarefas, "tarefa", "tarefas") : "",
            d.eventos ? plural(d.eventos, "evento", "eventos") : "",
          ].filter(Boolean);
          return (
            <li key={d.data} className="min-w-0 border-linha/70 not-first:border-t sm:border-t-0! sm:not-first:border-l">
              <Link
                href={`/tarefas?dia=${d.data}`}
                aria-label={`${dataPorExtenso(d.data)}${d.feriado ? `, ${d.feriado}` : ""}: ${[...partes, d.estMin ? `${formatarMinutos(d.estMin)} estimadas` : ""].filter(Boolean).join(", ") || "nada marcado"}`}
                className="flex min-h-12 items-center gap-3 py-1.5 hover:bg-robo/10 sm:h-full sm:items-stretch sm:px-3 sm:py-0.5"
              >
                <span aria-hidden className="coluna">
                  <span className="bg-robo" style={{ height: `${(d.estMin / maior) * 100}%` }} />
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-x-3 sm:block">
                  <span className="w-14 whitespace-nowrap sm:flex sm:w-auto sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-2">
                    <span>
                      <span className="text-grafite">{nomeCurtoDoDia(d.data)}</span> <strong className="tabular-nums">{d.data.slice(8)}</strong>
                    </span>
                  </span>
                  <span className="order-3 ml-auto font-bold tabular-nums sm:ml-0 sm:flex sm:min-h-6 sm:items-baseline sm:gap-2">
                    {d.estMin ? formatarMinutos(d.estMin) : ""}
                    {d.feriado && <span className="hidden min-w-0 truncate text-[0.75rem] font-normal text-sinal sm:block" title={d.feriado}>{d.feriado}</span>}
                  </span>
                  <span className="text-[0.8125rem] leading-snug text-grafite sm:block sm:min-h-[1.125rem] sm:text-[0.75rem]">
                    {partes.join(" · ")}
                    {d.feriado && <span className="block text-sinal sm:hidden">{d.feriado}</span>}
                    {!partes.length && !d.feriado && "nada marcado"}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Painel>
  );
}
