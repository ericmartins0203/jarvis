"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { eventosDoDia } from "@/lib/agenda/dia";
import type { RespostaAgenda } from "@/lib/agenda/tipos";
import { horaEncaixada, mesDeslocado, montarDia, semanasDoMes, tarefasDoDia, type Bloco } from "@/lib/tarefas/calendario";
import { dataPorExtenso, hojeNoFuso, horaDosMinutos, mesPorExtenso, minutosDaHora, nomeCurtoDoDia } from "@/lib/tarefas/datas";
import type { Tarefa } from "@/lib/tarefas/tipos";
import type { DiaDaSemana } from "@/lib/tarefas/visao";
import { useEdicao } from "./edicao";
import { BlocoDeEvento, EtiquetaDeEvento, linhasDoDia, MarcaDeFeriado, useFeriados } from "./evento";

// As vistas com calendário: a grade do mês e a semana com horários. Arrastar
// usa o drag and drop do navegador (mouse); no toque e no teclado, o caminho
// é abrir a tarefa e mudar o dia e o horário no editor.

const PX_POR_HORA = 48;
const HORAS = Array.from({ length: 24 }, (_, h) => h);

interface Arraste {
  tarefa: Tarefa;
  /** Em que altura do bloco o mouse pegou, em pixels. */
  pega: number;
}
/** Onde a tarefa cairia agora: um dia, com ou sem horário. */
interface Destino {
  data: string;
  hora?: string;
}

function useArraste() {
  const edicao = useEdicao();
  const [arraste, setArraste] = useState<Arraste | null>(null);
  const [destino, setDestino] = useState<Destino | null>(null);
  const limpar = () => {
    setArraste(null);
    setDestino(null);
  };

  /** Para o elemento que se arrasta. */
  const origem = (t: Tarefa) => ({
    draggable: Boolean(edicao) && !t.feita,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", t.texto);
      setArraste({ tarefa: t, pega: e.clientY - e.currentTarget.getBoundingClientRect().top });
    },
    onDragEnd: limpar,
  });

  /** Para o lugar que recebe. */
  const alvo = (calcular: (e: React.DragEvent, a: Arraste) => Destino) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!arraste) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const novo = calcular(e, arraste);
      setDestino((d) => (d?.data === novo.data && d.hora === novo.hora ? d : novo));
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDestino(null);
    },
    onDrop: (e: React.DragEvent) => {
      if (!arraste) return;
      e.preventDefault();
      const { data, hora } = calcular(e, arraste);
      edicao?.mover(arraste.tarefa, data, hora);
      limpar();
    },
  });

  return { arraste, destino, origem, alvo };
}

type Origem = ReturnType<typeof useArraste>["origem"];
const ContextoOrigem = createContext<Origem | null>(null);

function descrever(t: Tarefa) {
  return [t.hora, t.texto, t.projeto, t.est && `estimativa ${t.est}`, t.feita && "feita"].filter(Boolean).join(", ");
}

function cores(t: Tarefa, atrasada: boolean) {
  if (t.feita) return "border-linha bg-fundo text-grafite line-through decoration-1";
  if (atrasada) return "border-oxido bg-superficie text-oxido";
  if (t.prio === "alta") return "border-tinta bg-tinta text-fundo";
  return "border-grafite/60 bg-superficie text-tinta";
}

/** Uma tarefa numa linha: no mês e na faixa "sem horário" da semana. */
function Etiqueta({ t, hoje }: { t: Tarefa; hoje: string }) {
  const edicao = useEdicao();
  const origem = useContext(ContextoOrigem);
  const atrasada = !t.feita && Boolean(t.prazo && t.prazo < hoje);
  return (
    <button
      type="button"
      {...origem?.(t)}
      onClick={() => edicao?.editar(t)}
      aria-label={descrever(t)}
      title={descrever(t)}
      className={`block w-full truncate rounded-[3px] border px-1.5 py-0.5 text-left text-[0.75rem] leading-snug ${cores(t, atrasada)}`}
    >
      {t.hora && !t.feita && <span className="mr-1 font-semibold tabular-nums">{t.hora}</span>}
      {t.texto}
    </button>
  );
}

/* ---------- Mês ---------- */

export function VistaMes({
  tarefas,
  agenda,
  hoje,
  deslocamento,
  aoMudar,
  aoAbrirSemana,
  aoAbrirDia,
}: {
  tarefas: Tarefa[];
  agenda: RespostaAgenda | null;
  hoje: string;
  deslocamento: number;
  aoMudar: (m: number) => void;
  aoAbrirSemana: (dia: string) => void;
  aoAbrirDia: (dia: string) => void;
}) {
  const edicao = useEdicao();
  const { destino, origem, alvo } = useArraste();
  const mes = mesDeslocado(hoje, deslocamento);
  const semanas = useMemo(() => semanasDoMes(mes), [mes]);
  const feriados = useFeriados(agenda);

  return (
    <ContextoOrigem.Provider value={origem}>
      <Navegacao
        titulo={mesPorExtenso(mes)}
        nome="mês"
        atual={deslocamento === 0}
        aoMudar={(d) => aoMudar(d === 0 ? 0 : deslocamento + d)}
      />
      <div className="overflow-hidden rounded-[4px] border border-linha">
        <div aria-hidden className="grid grid-cols-7 border-b border-linha bg-superficie text-[0.8125rem] text-grafite">
          {semanas[0].map((d) => (
            <span key={d} className="px-2 py-1">
              {nomeCurtoDoDia(d)}
            </span>
          ))}
        </div>
        {semanas.map((dias) => (
          <div key={dias[0]} className="grid grid-cols-7 border-b border-linha last:border-b-0">
            {dias.map((d) => {
              const doDia = tarefasDoDia(tarefas, d);
              const compromissos = linhasDoDia(agenda?.eventos ?? [], d);
              const feriado = feriados.get(d);
              // Cabem 4 linhas; acima disso, 3 e o "mais". Se os dois disputam, cada um tem lugar.
              const total = doDia.length + compromissos.length;
              const cabem = total > 4 ? 3 : 4;
              const nEventos = Math.min(compromissos.length, Math.max(1, cabem - doDia.length));
              const visiveis = doDia.slice(0, cabem - nEventos);
              const escondidas = total - nEventos - visiveis.length;
              const fora = d.slice(0, 7) !== mes.slice(0, 7);
              return (
                <section
                  key={d}
                  aria-label={dataPorExtenso(d)}
                  data-dia={d}
                  // Muda só o dia: o horário que a tarefa já tinha continua.
                  {...alvo((_, a) => ({ data: d, hora: a.tarefa.hora }))}
                  className={`group relative min-h-16 min-w-0 border-r border-linha p-1 last:border-r-0 sm:min-h-[7.5rem] ${
                    fora ? "bg-superficie/40" : ""
                  } ${destino?.data === d ? "ring-2 ring-foco ring-inset" : ""}`}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => aoAbrirSemana(d)}
                      aria-label={`Abrir a semana de ${dataPorExtenso(d)}`}
                      className={`hidden rounded-[3px] px-1.5 text-[0.875rem] tabular-nums hover:underline sm:block ${
                        d === hoje ? "bg-sinal font-bold text-sinal-tinta" : fora ? "text-grafite" : "font-semibold"
                      }`}
                    >
                      {Number(d.slice(8))}
                    </button>
                    <span className="hidden min-w-0 sm:flex">
                      <MarcaDeFeriado nome={feriado} />
                    </span>
                    {edicao && (
                      <button
                        type="button"
                        onClick={() => edicao.nova({ prazo: d })}
                        aria-label={`Nova tarefa em ${dataPorExtenso(d)}`}
                        className="ml-auto hidden px-1.5 leading-none text-grafite opacity-0 group-hover:opacity-100 hover:text-tinta focus-visible:opacity-100 sm:block"
                      >
                        +
                      </button>
                    )}
                  </div>
                  <div className="mt-1 hidden space-y-0.5 sm:block">
                    {compromissos.slice(0, nEventos).map((c) => (
                      <EtiquetaDeEvento key={c.evento.id} {...c} />
                    ))}
                    {visiveis.map((t) => (
                      <Etiqueta key={t.id} t={t} hoje={hoje} />
                    ))}
                    {escondidas > 0 && (
                      <button
                        type="button"
                        onClick={() => aoAbrirSemana(d)}
                        className="px-1.5 text-[0.75rem] text-grafite hover:text-tinta hover:underline"
                      >
                        mais {escondidas}
                      </button>
                    )}
                  </div>
                  {/* No celular não cabe texto: o dia inteiro é um botão que abre a lista dele. */}
                  <button
                    type="button"
                    onClick={() => aoAbrirDia(d)}
                    aria-label={[
                      `${dataPorExtenso(d)}: ${doDia.length} ${doDia.length === 1 ? "tarefa" : "tarefas"}`,
                      compromissos.length && `${compromissos.length} na agenda`,
                      feriado && `feriado, ${feriado}`,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    className="absolute inset-0 flex flex-col items-center gap-1.5 pt-2 sm:hidden"
                  >
                    <span
                      className={`rounded-[3px] px-1.5 text-[0.9375rem] tabular-nums ${
                        d === hoje ? "bg-sinal font-bold text-sinal-tinta" : fora ? "text-grafite" : "font-semibold"
                      } ${feriado ? "underline decoration-foco decoration-2 underline-offset-4" : ""}`}
                    >
                      {Number(d.slice(8))}
                    </span>
                    <span className="flex flex-wrap justify-center gap-0.5 px-1">
                      {compromissos.slice(0, 3).map((c) => (
                        <span key={c.evento.id} className="size-1.5 bg-foco" />
                      ))}
                      {doDia.slice(0, 5).map((t) => (
                        <span
                          key={t.id}
                          className={`size-1.5 rounded-full ${
                            t.feita ? "bg-linha" : d < hoje ? "bg-oxido" : t.prio === "alta" ? "bg-tinta" : "bg-grafite"
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </ContextoOrigem.Provider>
  );
}

/* ---------- Semana ---------- */

/** O minuto do dia, agora, no fuso do JARVIS. Só no navegador, para não divergir do servidor. */
function useAgora(fuso: string) {
  const [agora, setAgora] = useState<{ dia: string; min: number } | null>(null);
  useEffect(() => {
    const ler = () => {
      const d = new Date();
      const hora = new Intl.DateTimeFormat("en-GB", { timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      setAgora({ dia: hojeNoFuso(fuso, d), min: minutosDaHora(hora.format(d)) });
    };
    ler();
    const id = setInterval(ler, 60_000);
    return () => clearInterval(id);
  }, [fuso]);
  return agora;
}

export function GradeDaSemana({
  tarefas,
  agenda,
  dias,
  hoje,
  fuso,
}: {
  tarefas: Tarefa[];
  agenda: RespostaAgenda | null;
  dias: DiaDaSemana[];
  hoje: string;
  fuso: string;
}) {
  const edicao = useEdicao();
  const { arraste, destino, origem, alvo } = useArraste();
  const agora = useAgora(fuso);
  const rolagem = useRef<HTMLDivElement>(null);
  const feriados = useFeriados(agenda);
  const semana = useMemo(
    () =>
      dias.map((d) => {
        const { comHora, noTopo } = eventosDoDia(agenda?.eventos ?? [], d.data);
        return { ...d, noTopo, ...montarDia(tarefas, d.data, comHora) };
      }),
    [tarefas, agenda, dias],
  );

  // Abre às 8h, ou antes se houver algo mais cedo: ao trocar de semana e quando a
  // agenda chega. Depois que a pessoa mexe na grade, não. (Comparar o scrollTop não
  // serve: o navegador o ajusta sozinho quando o topo cresce.)
  const segunda = dias[0].data;
  const agendaChegou = agenda !== null;
  const mexeu = useRef<string | null>(null);
  const anotarQueMexeu = () => {
    mexeu.current = segunda;
  };
  useEffect(() => {
    const grade = rolagem.current;
    if (!grade || mexeu.current === segunda) return;
    const cedo = Math.min(8 * 60, ...semana.flatMap((d) => [
      ...d.blocos.map((b) => b.inicio),
      // O fim de um compromisso da véspera não puxa a grade para a madrugada.
      ...d.compromissos.flatMap((c) => (c.parte.continuaAntes ? [] : [c.inicio])),
    ]));
    grade.scrollTop = (cedo / 60) * PX_POR_HORA - 8;
  }, [segunda, agendaChegou]);

  const minutosNoMouse = (e: React.MouseEvent, pega = 0) =>
    ((e.clientY - e.currentTarget.getBoundingClientRect().top - pega) / PX_POR_HORA) * 60;

  return (
    <ContextoOrigem.Provider value={origem}>
      <div
        ref={rolagem}
        tabIndex={0}
        role="region"
        aria-label="Semana com horários"
        onWheel={anotarQueMexeu}
        onTouchMove={anotarQueMexeu}
        onPointerDown={anotarQueMexeu}
        onKeyDown={anotarQueMexeu}
        className="relative max-h-[42rem] overflow-y-auto rounded-[4px] border border-linha"
      >
        <div className="sticky top-0 z-[5] grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))] border-b border-linha bg-superficie">
          <span className="self-end px-1.5 pb-1.5 text-right text-[0.6875rem] leading-tight text-grafite">sem horário</span>
          {semana.map((d) => (
            <section
              key={d.data}
              aria-label={`${dataPorExtenso(d.data)}, sem horário`}
              data-sem-hora={d.data}
              {...alvo(() => ({ data: d.data }))}
              className={`min-w-0 border-l border-linha p-1 ${
                destino?.data === d.data && !destino.hora ? "ring-2 ring-foco ring-inset" : ""
              }`}
            >
              <div className="flex items-center gap-1 px-0.5">
                <span className={`shrink-0 rounded-[3px] px-1 text-[0.875rem] ${d.data === hoje ? "bg-sinal font-semibold text-sinal-tinta" : ""}`}>
                  {nomeCurtoDoDia(d.data)} <strong>{d.data.slice(8)}</strong>
                </span>
                <MarcaDeFeriado nome={feriados.get(d.data)} />
                {edicao && (
                  <button
                    type="button"
                    onClick={() => edicao.nova({ prazo: d.data })}
                    aria-label={`Nova tarefa em ${dataPorExtenso(d.data)}`}
                    title="Nova tarefa neste dia"
                    className="ml-auto px-1 leading-none text-grafite hover:text-tinta"
                  >
                    +
                  </button>
                )}
              </div>
              <div className="mt-1 max-h-32 min-h-6 space-y-0.5 overflow-y-auto">
                {d.noTopo.map((e) => (
                  <EtiquetaDeEvento key={e.id} evento={e} data={d.data} />
                ))}
                {d.semHora.map((t) => (
                  <Etiqueta key={t.id} t={t} hoje={hoje} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]" style={{ height: 24 * PX_POR_HORA }}>
          <div aria-hidden className="relative">
            {HORAS.slice(1).map((h) => (
              <span
                key={h}
                className="absolute right-1.5 -translate-y-1/2 text-[0.75rem] text-grafite tabular-nums"
                style={{ top: h * PX_POR_HORA }}
              >
                {horaDosMinutos(h * 60)}
              </span>
            ))}
          </div>
          {semana.map((d) => (
            <section
              key={d.data}
              aria-label={`${dataPorExtenso(d.data)}, com horário`}
              data-horas={d.data}
              {...alvo((e, a) => ({ data: d.data, hora: horaEncaixada(minutosNoMouse(e, a.pega)) }))}
              onClick={(e) => {
                if (e.target === e.currentTarget) edicao?.nova({ prazo: d.data, hora: horaEncaixada(minutosNoMouse(e), "baixo") });
              }}
              title={edicao ? "Clique num horário vazio para criar uma tarefa" : undefined}
              className={`relative min-w-0 border-l border-linha ${d.data === hoje ? "bg-sinal/10" : ""}`}
              style={{
                backgroundImage: `repeating-linear-gradient(to bottom, var(--linha) 0 1px, transparent 1px ${PX_POR_HORA}px)`,
              }}
            >
              {d.compromissos.map((c) => {
                const altura = ((c.fim - c.inicio) / 60) * PX_POR_HORA;
                return (
                  <BlocoDeEvento key={c.parte.evento.id} parte={c.parte} baixo={altura < 32} vazado={arraste !== null} style={posicao(c)} />
                );
              })}
              {d.blocos.map((b) => (
                <BlocoDaSemana key={b.tarefa.id} b={b} hoje={hoje} apagado={arraste?.tarefa.id === b.tarefa.id} />
              ))}
              {destino?.data === d.data && destino.hora && arraste && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0.5 z-[2] rounded-[3px] border-2 border-foco bg-foco/15 px-1 text-[0.75rem] font-semibold tabular-nums"
                  style={{
                    top: (minutosDaHora(destino.hora) / 60) * PX_POR_HORA,
                    height: (Math.max(30, arraste.tarefa.estMin ?? 30) / 60) * PX_POR_HORA,
                  }}
                >
                  {destino.hora}
                </span>
              )}
              {agora?.dia === d.data && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-[3] border-t-2 border-oxido"
                  style={{ top: (agora.min / 60) * PX_POR_HORA }}
                />
              )}
            </section>
          ))}
        </div>
      </div>
      <p className="mt-3 max-w-[62ch] text-[0.8125rem] leading-snug text-grafite">
        Arraste para mudar o dia ou o horário; soltar no topo tira o horário. Levar para um dia mais à frente conta como adiar.
      </p>
    </ContextoOrigem.Provider>
  );
}

function posicao(b: { inicio: number; fim: number; coluna: number; colunas: number }) {
  return {
    top: (b.inicio / 60) * PX_POR_HORA,
    height: ((b.fim - b.inicio) / 60) * PX_POR_HORA - 1,
    left: `calc(${(b.coluna / b.colunas) * 100}% + 2px)`,
    width: `calc(${100 / b.colunas}% - 4px)`,
  };
}

function BlocoDaSemana({ b, hoje, apagado }: { b: Bloco; hoje: string; apagado: boolean }) {
  const edicao = useEdicao();
  const origem = useContext(ContextoOrigem);
  const t = b.tarefa;
  const altura = ((b.fim - b.inicio) / 60) * PX_POR_HORA;
  const baixo = altura < 32;
  return (
    <button
      type="button"
      data-tarefa={t.id}
      {...origem?.(t)}
      onClick={() => edicao?.editar(t)}
      aria-label={descrever(t)}
      title={descrever(t)}
      className={`absolute z-[1] flex overflow-hidden rounded-[3px] border px-1.5 text-left text-[0.75rem] leading-tight ${
        baixo ? "items-center gap-1" : "flex-col py-0.5"
      } ${t.estMin ? "" : "border-dashed"} ${apagado ? "opacity-40" : ""} ${cores(t, !t.feita && t.prazo! < hoje)}`}
      style={posicao(b)}
    >
      <span className="shrink-0 font-semibold tabular-nums">{t.hora}</span>
      <span className={baixo ? "truncate" : "min-h-0 break-words"}>{t.texto}</span>
    </button>
  );
}

/* ---------- Cabeçalho das duas vistas ---------- */

export function Navegacao({
  titulo,
  detalhe,
  nome,
  atual,
  aoMudar,
}: {
  titulo: string;
  detalhe?: string;
  nome: "mês" | "semana";
  atual: boolean;
  /** -1, +1 ou 0 para voltar a hoje. */
  aoMudar: (passo: -1 | 0 | 1) => void;
}) {
  const botao = "rounded-[4px] border border-linha px-2.5 py-1 hover:bg-superficie";
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-2">
      <h2 className="text-[1.3125rem] font-bold tracking-[-0.01em] first-letter:uppercase">{titulo}</h2>
      {detalhe && <span className="text-[0.875rem] text-grafite">{detalhe}</span>}
      <div className="flex gap-1 text-[0.875rem] sm:ml-auto">
        <button type="button" onClick={() => aoMudar(-1)} aria-label={`${nome} anterior`} className={botao}>
          Anterior
        </button>
        <button type="button" onClick={() => aoMudar(0)} disabled={atual} className={`${botao} disabled:opacity-50`}>
          Hoje
        </button>
        <button type="button" onClick={() => aoMudar(1)} aria-label={`próximo ${nome}`.replace("próximo semana", "próxima semana")} className={botao}>
          Próxim{nome === "mês" ? "o" : "a"}
        </button>
      </div>
    </div>
  );
}
