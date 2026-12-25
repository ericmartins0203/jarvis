"use client";

import Link from "next/link";
import type { Evento, RespostaAgenda } from "@/lib/agenda/tipos";
import { agendaTemDados, proximosEventos, type ProximoDia, type ResumoDoDia } from "@/lib/inicio/resumo";
import { dataCurta, dataPorExtenso, diasEntre, minutosDaHora, nomeCurtoDoDia, prazoRelativo } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import type { Tarefa } from "@/lib/tarefas/tipos";
import { LinhaTarefa } from "../tarefas/linha-tarefa";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const linkDiscreto = "inline-flex min-h-10 items-center text-grafite underline underline-offset-[3px] hover:text-tinta";

/** Um painel com cantos marcados. */
export function Painel({ id, titulo, detalhe, tom, children }: {
  id: string;
  titulo: string;
  detalhe?: React.ReactNode;
  tom?: "oxido";
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`moldura px-4 py-3.5 sm:px-5 ${tom === "oxido" ? "moldura-oxido" : ""}`}>
      <h2 id={id} tabIndex={-1} className={`flex items-baseline justify-between gap-4 text-[1.0625rem] font-bold ${tom === "oxido" ? "text-oxido" : ""}`}>
        <span>{titulo}</span>
        {detalhe && <span className="text-[0.875rem] font-normal text-grafite tabular-nums">{detalhe}</span>}
      </h2>
      {children}
    </section>
  );
}

function Lista({ tarefas, hoje, semPrazo }: { tarefas: Tarefa[]; hoje: string; semPrazo?: boolean }) {
  return (
    <ul className="mt-1 divide-y divide-linha/70">
      {tarefas.map((t) => (
        <LinhaTarefa key={t.id} t={t} hoje={hoje} semPrazo={semPrazo} />
      ))}
    </ul>
  );
}

export function BlocoDeTarefas({ resumo, hoje, aoCriar }: { resumo: ResumoDoDia; hoje: string; aoCriar: () => void }) {
  const { atrasadas, hoje: deHoje, feitasHoje } = resumo;
  return (
    <div className="space-y-4">
      {atrasadas.length > 0 && (
        <Painel id="atrasadas" titulo="Atrasadas" detalhe={atrasadas.length} tom="oxido">
          <Lista tarefas={atrasadas.slice(0, 5)} hoje={hoje} />
          {atrasadas.length > 5 && (
            <Link href="/tarefas?dia=atrasadas" className={linkDiscreto}>
              Ver as {atrasadas.length}
            </Link>
          )}
        </Painel>
      )}
      <Painel id="hoje" titulo="Hoje" detalhe={deHoje.length || undefined}>
        {deHoje.length > 0 ? (
          <>
            <Lista tarefas={deHoje.slice(0, 8)} hoje={hoje} semPrazo />
            {deHoje.length > 8 && (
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

export function BlocoDeEventos({ agenda, agora, hoje }: {
  agenda: RespostaAgenda | null;
  agora: { dia: string; min: number } | null;
  hoje: string;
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
    const eventos = proximosEventos(agenda.eventos, agora);
    corpo = eventos.length ? (
      <ul className="mt-1.5 divide-y divide-linha/70">
        {eventos.map((e) => {
          const q = quando(e, hoje, agora.min);
          return (
            <li key={e.id} className="grid grid-cols-[6.25rem_1fr] gap-3 py-2 text-[0.9375rem] leading-snug">
              <span className={`tabular-nums ${q.agora ? "font-semibold text-sinal" : "text-grafite"}`}>
                {q.dia && <span className="block">{q.dia}</span>}
                {q.hora}
              </span>
              <span className="min-w-0 break-words">
                {e.titulo}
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
      <dl className="mt-2 space-y-3">
        {linhas.map((l) => (
          <div key={l.nome}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[0.9375rem] text-grafite">{l.nome}</dt>
              {l.semNada ? (
                <dd className="text-[0.9375rem]">sem estimativa</dd>
              ) : (
                <dd className="text-[1.25rem] font-bold tabular-nums">{l.min ? formatarMinutos(l.min) : "0h"}</dd>
              )}
            </div>
            <div aria-hidden className="mt-1 h-1 bg-linha">
              <div className={`h-full ${l.cor}`} style={{ width: `${(l.min / maior) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      {faltam.length > 0 && <p className="mt-3 text-[0.8125rem] text-grafite">Sem estimativa: {faltam.join(" e ")}.</p>}
    </Painel>
  );
}

export function BlocoDeDias({ dias }: { dias: ProximoDia[] }) {
  const maior = Math.max(240, ...dias.map((d) => d.estMin));
  return (
    <Painel id="dias" titulo="Próximos dias">
      <ul className="mt-2 grid sm:grid-cols-7">
        {dias.map((d) => {
          const partes = [
            d.tarefas ? plural(d.tarefas, "tarefa", "tarefas") : "",
            d.eventos ? plural(d.eventos, "evento", "eventos") : "",
          ].filter(Boolean);
          return (
            <li key={d.data} className="min-w-0 border-linha/70 not-first:border-t sm:border-t-0! sm:not-first:border-l">
              <Link
                href={`/tarefas?dia=${d.data}`}
                aria-label={`${dataPorExtenso(d.data)}${d.feriado ? `, ${d.feriado}` : ""}: ${partes.join(", ") || "nada marcado"}`}
                className="group grid min-h-11 grid-cols-[4rem_1fr_auto] items-center gap-x-3 py-2 sm:flex sm:h-full sm:flex-col sm:items-stretch sm:px-3 sm:hover:bg-superficie"
              >
                <span className="whitespace-nowrap">
                  <span className="text-grafite">{nomeCurtoDoDia(d.data)}</span> <strong className="tabular-nums">{d.data.slice(8)}</strong>
                </span>
                <span className="text-[0.8125rem] leading-snug text-grafite sm:order-3 sm:mt-1.5">
                  {partes.map((p) => (
                    <span key={p} className="mr-2 inline-block sm:mr-0 sm:block">{p}</span>
                  ))}
                  {d.feriado && <span className="block text-sinal">{d.feriado}</span>}
                  {!partes.length && !d.feriado && "nada marcado"}
                </span>
                <span className="text-[0.875rem] tabular-nums sm:order-2 sm:mt-1.5">
                  <span className="sm:block sm:min-h-5">{d.estMin ? formatarMinutos(d.estMin) : ""}</span>
                  <span aria-hidden className="mt-1 hidden h-1 bg-linha sm:block">
                    <span className="block h-full bg-robo" style={{ width: `${(d.estMin / maior) * 100}%` }} />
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
