"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { dataCurta, dataPorExtenso, diaMes, ehDataValida, inicioDaSemana, prazoRelativo, somarDias } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import type { Prioridade, Tarefa } from "@/lib/tarefas/tipos";
import {
  agruparPorPrazo,
  agruparPorProjeto,
  concluidasRecentes,
  faixaDoTempo,
  filtrar,
  grupoDe,
  nomesDeProjetos,
  resumir,
  semana,
  SEM_PROJETO,
} from "@/lib/tarefas/visao";
import type { Intervalo, RespostaAgenda } from "@/lib/agenda/tipos";
import { useAgenda } from "@/components/usar-agenda";
import { mesDeslocado, semanasAte, semanasDoMes, tarefasDoDia } from "@/lib/tarefas/calendario";
import { GradeDaSemana, Navegacao, VistaMes } from "./calendario";
import { ProvedorDeEdicao, useEdicao, useQuadroEditavel } from "./edicao";
import { AvisoDaAgenda, LinhaDeEvento, linhasDoDia, MarcaDeFeriado, useFeriados } from "./evento";
import { Faixa } from "./faixa";
import { LinhaTarefa } from "./linha-tarefa";

type Vista = "lista" | "semana" | "mes" | "projetos";

const VISTAS: { id: Vista; nome: string }[] = [
  { id: "lista", nome: "Lista" },
  { id: "semana", nome: "Semana" },
  { id: "mes", nome: "Mês" },
  { id: "projetos", nome: "Projetos" },
];

interface Props {
  tarefas: Tarefa[];
  hoje: string;
  fuso: string;
  demo: boolean;
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** Junta "a", "b" e "c" como se fala. */
function emFrase(partes: string[]) {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

/** O estado da tela mora na URL, para o recarregar e o voltar funcionarem. */
function useEstadoNaUrl() {
  const params = useSearchParams();
  const atualizar = (mudancas: Record<string, string | undefined>) => {
    const novo = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(mudancas)) {
      if (v) novo.set(k, v);
      else novo.delete(k);
    }
    const qs = novo.toString();
    // API de histórico nativa: o Next sincroniza o useSearchParams sem ir ao servidor.
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const vista = (params.get("v") as Vista) ?? "lista";
  const prio = params.get("prio") as Prioridade | null;
  return {
    vista: VISTAS.some((x) => x.id === vista) ? vista : "lista",
    projeto: params.get("projeto") ?? undefined,
    prio: prio === "alta" || prio === "media" || prio === "baixa" ? prio : undefined,
    busca: params.get("q") ?? "",
    dia: params.get("dia") ?? undefined,
    semana: Number.parseInt(params.get("s") ?? "0", 10) || 0,
    mes: Number.parseInt(params.get("m") ?? "0", 10) || 0,
    atualizar,
  };
}

/** Os dias que a vista mostra. null = ela não mostra compromissos. */
function intervaloDaVista(
  e: { vista: Vista; dia?: string; semana: number; mes: number },
  hoje: string,
): Intervalo | null {
  if (e.vista === "semana") {
    const de = inicioDaSemana(somarDias(hoje, e.semana * 7));
    return { de, ate: somarDias(de, 6) };
  }
  if (e.vista === "mes") {
    const dias = semanasDoMes(mesDeslocado(hoje, e.mes)).flat();
    return { de: dias[0], ate: dias[dias.length - 1] };
  }
  if (e.vista === "lista" && e.dia && ehDataValida(e.dia)) return { de: e.dia, ate: e.dia };
  return null;
}

/** Digitando num campo, as teclas são do campo, não atalhos. */
function digitando(alvo: EventTarget | null) {
  const el = alvo as HTMLElement | null;
  return Boolean(el?.closest("input, textarea, select, [contenteditable=true], dialog"));
}

export function Quadro({ tarefas: doServidor, hoje, fuso, demo }: Props) {
  const estado = useEstadoNaUrl();
  const projetos = useMemo(
    () => nomesDeProjetos(doServidor).filter((p) => p !== SEM_PROJETO),
    [doServidor],
  );
  const { tarefas, edicao, editor, aviso, limparAviso } = useQuadroEditavel(doServidor, hoje, projetos);
  const [busca, setBusca] = useState(estado.busca);

  // A busca escreve na URL com um respiro, para não reescrever a cada tecla.
  useEffect(() => {
    const id = setTimeout(() => {
      if (busca !== estado.busca) estado.atualizar({ q: busca || undefined });
    }, 200);
    return () => clearTimeout(id);
  }, [busca]);

  const filtro = { projeto: estado.projeto, prio: estado.prio, busca: estado.busca };
  const visiveis = useMemo(
    () => filtrar(tarefas, filtro),
    [tarefas, filtro.projeto, filtro.prio, filtro.busca],
  );
  const resumo = useMemo(() => resumir(tarefas, hoje), [tarefas, hoje]);
  const faixa = useMemo(() => faixaDoTempo(visiveis, hoje), [visiveis, hoje]);
  const opcoesDeProjeto = useMemo(() => nomesDeProjetos(tarefas), [tarefas]);
  const filtrando = Boolean(estado.projeto || estado.prio || estado.busca || estado.dia);

  const escolherDia = (dia: string) =>
    estado.atualizar({ dia: estado.dia === dia ? undefined : dia, v: undefined });
  const escolherProjeto = (projeto: string) => estado.atualizar({ projeto });
  // A nova tarefa já vem com o dia e o projeto que estão filtrados.
  const novaTarefa = () =>
    edicao.nova({
      prazo: estado.dia && estado.dia !== "atrasadas" ? estado.dia : undefined,
      projeto: estado.projeto && estado.projeto !== SEM_PROJETO ? estado.projeto : undefined,
    });

  // Só pede a agenda dos dias que a vista mostra; na Lista, a do dia escolhido.
  const { agenda } = useAgenda(intervaloDaVista(estado, hoje));

  // "n" abre uma nova tarefa, fora dos campos de texto.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "n" || e.metaKey || e.ctrlKey || e.altKey || digitando(e.target)) return;
      e.preventDefault();
      novaTarefa();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  return (
    <ProvedorDeEdicao valor={edicao}>
    <main className="mx-auto max-w-[68rem] px-4 pt-6 pb-20 sm:px-8 sm:pt-10">
      <header className="flex items-center justify-between gap-4">
        <p className="text-[0.9375rem] font-extrabold tracking-[0.02em]">JARVIS</p>
        <div className="flex items-center gap-3">
          {demo && (
            <p className="rounded-[3px] border border-grafite/50 px-2 py-0.5 text-[0.75rem] whitespace-nowrap text-grafite">
              demo<span className="hidden sm:inline"> com tarefas fictícias</span>
            </p>
          )}
          <button
            type="button"
            onClick={novaTarefa}
            title="Nova tarefa (atalho: n)"
            className="rounded-[4px] bg-tinta px-3.5 py-1.5 text-[0.9375rem] font-semibold whitespace-nowrap text-fundo"
          >
            Nova tarefa
          </button>
        </div>
      </header>

      {aviso && (
        <p role="alert" className="mt-4 flex items-baseline justify-between gap-4 rounded-[4px] border border-oxido/60 px-3 py-2 text-[0.9375rem] text-oxido">
          {aviso}
          <button type="button" onClick={limparAviso} className="text-[0.8125rem] text-grafite hover:text-tinta">
            Fechar
          </button>
        </p>
      )}

      <section className="mt-8 sm:mt-12">
        <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-[-0.025em] sm:text-[3rem]">
          {dataPorExtenso(hoje)}
        </h1>
        <p className="mt-3 max-w-[60ch] text-[1.0625rem] leading-snug text-pretty">
          <Frase resumo={resumo} hoje={hoje} />
        </p>
      </section>

      <section className="mt-8" aria-label="Carga por dia">
        <Faixa
          hoje={hoje}
          atrasadas={faixa.atrasadas}
          dias={faixa.dias}
          selecionado={estado.dia}
          aoEscolher={escolherDia}
        />
      </section>

      <nav
        aria-label="Vistas e filtros"
        className="-mx-4 sm:sticky sm:top-0 sm:z-10 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-linha bg-fundo/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8"
      >
        <div role="tablist" aria-label="Vista" className="flex gap-1">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              role="tab"
              type="button"
              aria-selected={estado.vista === v.id}
              onClick={() => estado.atualizar({ v: v.id === "lista" ? undefined : v.id })}
              className={`rounded-[4px] px-3 py-1.5 text-[0.9375rem] ${
                estado.vista === v.id ? "bg-tinta font-semibold text-fundo" : "text-grafite hover:text-tinta"
              }`}
            >
              {v.nome}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 text-[0.875rem]">
          <label className="flex items-center gap-2">
            <span className="text-grafite">Projeto</span>
            <select
              value={estado.projeto ?? ""}
              onChange={(e) => estado.atualizar({ projeto: e.target.value || undefined })}
              className="max-w-[11rem] rounded-[4px] border border-linha bg-superficie px-2 py-1"
            >
              <option value="">todos</option>
              {opcoesDeProjeto.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-grafite">Prioridade</span>
            <select
              value={estado.prio ?? ""}
              onChange={(e) => estado.atualizar({ prio: e.target.value || undefined })}
              className="rounded-[4px] border border-linha bg-superficie px-2 py-1"
            >
              <option value="">todas</option>
              <option value="alta">alta</option>
              <option value="media">média</option>
              <option value="baixa">baixa</option>
            </select>
          </label>
          <label className="flex min-w-[12rem] flex-1 items-center gap-2 sm:max-w-[18rem]">
            <span className="sr-only">Buscar</span>
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar no texto"
              className="w-full rounded-[4px] border border-linha bg-superficie px-2.5 py-1 placeholder:text-grafite"
            />
          </label>
          {filtrando && (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                estado.atualizar({ projeto: undefined, prio: undefined, q: undefined, dia: undefined });
              }}
              className="text-grafite underline underline-offset-[3px] hover:text-tinta"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </nav>

      <div className="mt-6">
        <AvisoDaAgenda agenda={agenda} />
        {estado.vista === "lista" && (
          <VistaLista
            tarefas={visiveis}
            todas={tarefas}
            agenda={agenda}
            hoje={hoje}
            dia={estado.dia}
            aoLimparDia={() => estado.atualizar({ dia: undefined })}
            aoEscolherProjeto={escolherProjeto}
          />
        )}
        {estado.vista === "semana" && (
          <VistaSemana
            tarefas={visiveis}
            agenda={agenda}
            hoje={hoje}
            fuso={fuso}
            deslocamento={estado.semana}
            aoMudar={(s) => estado.atualizar({ s: s ? String(s) : undefined })}
            aoVerAtrasadas={() => estado.atualizar({ v: undefined, dia: "atrasadas" })}
          />
        )}
        {estado.vista === "mes" && (
          <VistaMes
            tarefas={visiveis}
            agenda={agenda}
            hoje={hoje}
            deslocamento={estado.mes}
            aoMudar={(m) => estado.atualizar({ m: m ? String(m) : undefined })}
            aoAbrirSemana={(dia) => {
              const s = semanasAte(hoje, dia);
              estado.atualizar({ v: "semana", s: s ? String(s) : undefined });
            }}
            aoAbrirDia={(dia) => estado.atualizar({ v: undefined, dia })}
          />
        )}
        {estado.vista === "projetos" && (
          <VistaProjetos tarefas={visiveis} hoje={hoje} aoEscolherProjeto={escolherProjeto} />
        )}
      </div>

      <footer className="mt-12 max-w-[62ch] border-t border-linha pt-4 text-[0.8125rem] leading-relaxed text-grafite">
        {demo ? (
          <p>
            Demo: as tarefas são fictícias e as mudanças ficam na memória do servidor, até ele reiniciar.
          </p>
        ) : (
          <p>
            Gravado no banco do JARVIS. Clique numa tarefa para editar; o círculo conclui. A tela relê
            sozinha quando você volta para esta aba.
          </p>
        )}
        <p className="mt-1">
          <a href="/agenda" className="underline underline-offset-[3px] hover:text-tinta">
            Google Agenda
          </a>
        </p>
      </footer>
    </main>
    {editor}
    </ProvedorDeEdicao>
  );
}

function Frase({ resumo, hoje }: { resumo: ReturnType<typeof resumir>; hoje: string }) {
  if (resumo.abertas === 0) return <>Nenhuma tarefa aberta.</>;
  const partes: string[] = [];
  if (resumo.atrasadas) partes.push(plural(resumo.atrasadas, "atrasada", "atrasadas"));
  partes.push(resumo.hoje ? `${resumo.hoje} para hoje` : "nada para hoje");
  const ate = dataCurta(somarDias(hoje, 7));
  if (resumo.estSemanaMin > 0) {
    partes.push(`${formatarMinutos(resumo.estSemanaMin)} estimadas até ${ate}`);
  } else if (resumo.semana) {
    partes.push(`${plural(resumo.semana, "tarefa", "tarefas")} até ${ate}`);
  }
  const semEst = resumo.semEstimativaNaSemana
    ? ` ${plural(resumo.semEstimativaNaSemana, "tarefa desse período está", "tarefas desse período estão")} sem estimativa.`
    : "";
  const feitas = resumo.feitasEm7Dias
    ? ` Nos últimos 7 dias, ${plural(resumo.feitasEm7Dias, "concluída", "concluídas")}.`
    : "";
  const texto = emFrase(partes);
  return (
    <>
      {texto.charAt(0).toUpperCase() + texto.slice(1)}.{semEst}
      {feitas}
    </>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-grafite">{children}</p>;
}

function VistaLista({
  tarefas,
  todas,
  agenda,
  hoje,
  dia,
  aoLimparDia,
  aoEscolherProjeto,
}: {
  tarefas: Tarefa[];
  todas: Tarefa[];
  agenda: RespostaAgenda | null;
  hoje: string;
  dia?: string;
  aoLimparDia: () => void;
  aoEscolherProjeto: (p: string) => void;
}) {
  const doDia = dia
    ? tarefas.filter((t) => (dia === "atrasadas" ? !t.feita && grupoDe(t, hoje) === "atrasadas" : t.prazo === dia))
    : tarefas;
  const grupos = agruparPorPrazo(doDia, hoje);
  const feitas = concluidasRecentes(dia ? [] : tarefas, hoje);
  const compromissos = dia ? linhasDoDia(agenda?.eventos ?? [], dia) : [];
  const feriado = useFeriados(agenda).get(dia ?? "");

  return (
    <div className="max-w-[46rem]">
      {dia && (
        <p className="mb-4 flex flex-wrap items-baseline gap-x-3 text-[0.9375rem]">
          <span>
            Mostrando{" "}
            <strong>
              {dia === "atrasadas"
                ? "as atrasadas"
                : prazoRelativo(dia, hoje) === dataCurta(dia)
                  ? dataCurta(dia)
                  : `${prazoRelativo(dia, hoje)}, ${dataCurta(dia)}`}
            </strong>
          </span>
          <button type="button" onClick={aoLimparDia} className="text-grafite underline underline-offset-[3px] hover:text-tinta">
            Ver todos os dias
          </button>
          <MarcaDeFeriado nome={feriado} />
        </p>
      )}

      {compromissos.length > 0 && (
        <section aria-label="Compromissos do dia" className="mb-6">
          <ul>
            {compromissos.map((c) => (
              <LinhaDeEvento key={c.evento.id} {...c} />
            ))}
          </ul>
        </section>
      )}

      {grupos.length === 0 && (
        <Vazio>
          {todas.some((t) => !t.feita)
            ? "Nenhuma tarefa aberta com esses filtros."
            : "Nenhuma tarefa aberta. Crie a próxima em Nova tarefa."}
        </Vazio>
      )}

      {grupos.map((g) => (
        <section key={g.id} aria-labelledby={`g-${g.id}`} className="mb-8">
          <h2
            id={`g-${g.id}`}
            className={`flex items-baseline justify-between gap-4 border-b pb-1.5 text-[1.3125rem] font-bold tracking-[-0.01em] ${
              g.id === "atrasadas" ? "border-oxido text-oxido" : g.id === "hoje" ? "border-sinal" : "border-linha"
            }`}
          >
            <span>
              {g.titulo} <span className="font-normal text-grafite">{g.itens.length}</span>
            </span>
            {g.estMin > 0 && (
              <span className="text-[0.875rem] font-normal text-grafite">{formatarMinutos(g.estMin)} estimadas</span>
            )}
          </h2>
          <ul>
            {g.itens.map((t) => (
              <LinhaTarefa
                key={t.id}
                t={t}
                hoje={hoje}
                semPrazo={g.id === "hoje" || g.id === "amanha"}
                aoEscolherProjeto={aoEscolherProjeto}
              />
            ))}
          </ul>
        </section>
      ))}

      {feitas.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-[0.9375rem] text-grafite hover:text-tinta">
            {plural(feitas.length, "concluída", "concluídas")} nos últimos 30 dias
          </summary>
          <ul className="mt-2">
            {feitas.map((t) => (
              <LinhaTarefa key={t.id} t={t} hoje={hoje} aoEscolherProjeto={aoEscolherProjeto} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function VistaSemana({
  tarefas,
  agenda,
  hoje,
  fuso,
  deslocamento,
  aoMudar,
  aoVerAtrasadas,
}: {
  tarefas: Tarefa[];
  agenda: RespostaAgenda | null;
  hoje: string;
  fuso: string;
  deslocamento: number;
  aoMudar: (s: number) => void;
  aoVerAtrasadas: () => void;
}) {
  const edicao = useEdicao();
  const feriados = useFeriados(agenda);
  const dias = useMemo(() => semana(tarefas, somarDias(hoje, deslocamento * 7)), [tarefas, hoje, deslocamento]);
  const deAntes = deslocamento === 0
    ? tarefas.filter((t) => !t.feita && t.prazo && t.prazo < dias[0].data)
    : [];
  const total = dias.reduce((s, d) => s + d.estMin, 0);

  return (
    <div>
      <Navegacao
        titulo={`${diaMes(dias[0].data)} a ${diaMes(dias[6].data)}`}
        detalhe={total > 0 ? `${formatarMinutos(total)} estimadas` : undefined}
        nome="semana"
        atual={deslocamento === 0}
        aoMudar={(d) => aoMudar(d === 0 ? 0 : deslocamento + d)}
      />

      {deAntes.length > 0 && (
        <p className="mb-4 text-[0.9375rem]">
          <span className="text-oxido">{plural(deAntes.length, "tarefa atrasada", "tarefas atrasadas")} de semanas anteriores.</span>{" "}
          <button type="button" onClick={aoVerAtrasadas} className="text-grafite underline underline-offset-[3px] hover:text-tinta">
            Ver na lista
          </button>
        </p>
      )}

      <div className="hidden md:block">
        <GradeDaSemana tarefas={tarefas} agenda={agenda} dias={dias} hoje={hoje} fuso={fuso} />
      </div>
      {/* No celular, sete colunas de horário não cabem: a semana vira uma lista por dia. */}
      <div className="grid gap-y-6 md:hidden">
        {dias.map((d) => {
          const ehHoje = d.data === hoje;
          const compromissos = linhasDoDia(agenda?.eventos ?? [], d.data);
          return (
            <section key={d.data} aria-label={dataPorExtenso(d.data)} className="min-w-0">
              <h3
                className={`flex items-baseline justify-between gap-2 border-b-2 pb-1 ${ehHoje ? "border-sinal" : "border-linha"}`}
              >
                <span className="text-[0.9375rem]">
                  <span className={ehHoje ? "font-semibold" : "text-grafite"}>{dataCurta(d.data).split(" ")[0]}</span>{" "}
                  <span className="font-bold">{d.data.slice(8)}</span>
                </span>
                <span className="mr-auto flex min-w-0">
                  <MarcaDeFeriado nome={feriados.get(d.data)} />
                </span>
                <span className="flex items-baseline gap-2">
                  {d.estMin > 0 && <span className="text-[0.75rem] text-grafite">{formatarMinutos(d.estMin)}</span>}
                  {edicao && (
                    <button
                      type="button"
                      onClick={() => edicao.nova({ prazo: d.data })}
                      aria-label={`Nova tarefa em ${dataPorExtenso(d.data)}`}
                      title="Nova tarefa neste dia"
                      className="rounded-[3px] px-1 text-[1rem] leading-none text-grafite hover:bg-superficie hover:text-tinta"
                    >
                      +
                    </button>
                  )}
                </span>
              </h3>
              {d.abertas.length === 0 && d.feitas.length === 0 && compromissos.length === 0 ? (
                <p className="pt-2 text-[0.8125rem] text-grafite">Nenhum prazo</p>
              ) : (
                <ul>
                  {compromissos.map((c) => (
                    <LinhaDeEvento key={c.evento.id} {...c} />
                  ))}
                  {tarefasDoDia(tarefas, d.data).map((t) => (
                    <LinhaTarefa key={t.id} t={t} hoje={hoje} semPrazo compacta />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function VistaProjetos({
  tarefas,
  hoje,
  aoEscolherProjeto,
}: {
  tarefas: Tarefa[];
  hoje: string;
  aoEscolherProjeto: (p: string) => void;
}) {
  const projetos = agruparPorProjeto(tarefas, hoje);
  if (projetos.length === 0) return <Vazio>Nenhuma tarefa com esses filtros.</Vazio>;

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
      {projetos.map((p) => {
        const detalhes = [
          plural(p.abertas.length, "aberta", "abertas"),
          p.atrasadas ? plural(p.atrasadas, "atrasada", "atrasadas") : "",
          p.estMin ? `${formatarMinutos(p.estMin)} estimadas` : "",
          p.proximoPrazo
            ? `${p.proximoPrazo < hoje ? "prazo mais antigo" : "próximo prazo"} ${prazoRelativo(p.proximoPrazo, hoje)}`
            : "",
        ].filter(Boolean);
        return (
          <section key={p.nome} aria-labelledby={`p-${p.nome}`} className="min-w-0">
            <h2 id={`p-${p.nome}`} className="text-[1.3125rem] font-bold tracking-[-0.01em]">
              <button
                type="button"
                onClick={() => aoEscolherProjeto(p.nome)}
                className={`text-left hover:underline hover:underline-offset-4 ${p.nome === SEM_PROJETO ? "text-grafite" : ""}`}
                title={`Ver só ${p.nome}`}
              >
                {p.nome}
              </button>
            </h2>
            <p className={`mt-0.5 border-b pb-2 text-[0.875rem] ${p.atrasadas ? "border-oxido" : "border-linha"} text-grafite`}>
              {emFrase(detalhes)}
              {p.feitasEm30Dias ? `; ${plural(p.feitasEm30Dias, "concluída", "concluídas")} em 30 dias` : ""}.
            </p>
            {p.abertas.length > 0 ? (
              <ul>
                {p.abertas.map((t) => (
                  <LinhaTarefa key={t.id} t={t} hoje={hoje} semProjeto />
                ))}
              </ul>
            ) : (
              <p className="pt-2 text-[0.875rem] text-grafite">Nada aberto.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
