import { useMemo } from "react";
import { eventosDoDia, horarioNoTopo, type ParteDeEvento } from "@/lib/agenda/dia";
import type { Evento, Feriado, RespostaAgenda } from "@/lib/agenda/tipos";
import { horaDosMinutos } from "@/lib/tarefas/datas";

// Compromissos do Google Agenda nas vistas. Só leitura: não são botões, não
// arrastam e não abrem o editor. A barra à esquerda e o fundo azulado os
// separam das tarefas, que têm contorno.

const VISUAL = "border-l-[3px] border-foco bg-foco/15 text-tinta";

interface Linha {
  evento: Evento;
  /** O dia em que a linha aparece. */
  data: string;
  /** Só para o que tem lugar na grade de horários. */
  parte?: ParteDeEvento;
}

/** Os eventos de um dia na ordem da lista: dia inteiro primeiro, depois por horário. */
export function linhasDoDia(eventos: Evento[], data: string): Linha[] {
  const { comHora, noTopo } = eventosDoDia(eventos, data);
  return [...noTopo.map((evento) => ({ evento, data })), ...comHora.map((parte) => ({ evento: parte.evento, data, parte }))];
}

export function feriadosPorDia(feriados: Feriado[]): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const f of feriados) mapa.set(f.data, mapa.has(f.data) ? `${mapa.get(f.data)}, ${f.nome}` : f.nome);
  return mapa;
}

export function useFeriados(agenda: RespostaAgenda | null) {
  return useMemo(() => feriadosPorDia(agenda?.feriados ?? []), [agenda]);
}

function horario(p: ParteDeEvento): string {
  const de = p.continuaAntes ? "desde ontem" : horaDosMinutos(p.inicio);
  const ate = p.continuaDepois ? "amanhã" : p.fim === 24 * 60 ? "00:00" : horaDosMinutos(p.fim);
  return p.continuaAntes ? `${de} até ${ate}` : `${de} a ${ate}`;
}

function descrever({ evento: e, data, parte }: Linha): string {
  return [`Agenda: ${e.titulo}`, parte ? horario(parte) : (horarioNoTopo(e, data) ?? "dia inteiro"), e.livre && "livre"].filter(Boolean).join(", ");
}

/** Uma linha estreita: no Mês e no topo da Semana. */
export function EtiquetaDeEvento(linha: Linha) {
  const { evento, data, parte } = linha;
  const quando = parte ? !parte.continuaAntes && horaDosMinutos(parte.inicio) : horarioNoTopo(evento, data);
  return (
    <p title={descrever(linha)} className={`truncate rounded-r-[3px] px-1.5 py-0.5 text-[0.75rem] leading-snug ${VISUAL}`}>
      <span className="sr-only">Agenda: </span>
      {quando && <span className="mr-1 tabular-nums">{quando}</span>}
      {evento.titulo}
    </p>
  );
}

/** O bloco na grade de horários. Deixa passar o arraste, para soltar uma tarefa por cima. */
export function BlocoDeEvento({
  parte,
  baixo,
  vazado,
  style,
}: {
  parte: ParteDeEvento;
  baixo: boolean;
  vazado: boolean;
  style: React.CSSProperties;
}) {
  return (
    <div
      data-evento={parte.evento.id}
      title={descrever({ evento: parte.evento, data: "", parte })}
      className={`absolute z-[1] flex cursor-default overflow-hidden px-1.5 text-[0.75rem] leading-tight ${VISUAL} ${
        baixo ? "items-center gap-1" : "flex-col py-0.5"
      } ${parte.continuaAntes ? "" : "rounded-tr-[3px]"} ${parte.continuaDepois ? "" : "rounded-br-[3px]"} ${
        vazado ? "pointer-events-none" : ""
      }`}
      style={style}
    >
      <span className="sr-only">Agenda: </span>
      <span className="shrink-0 tabular-nums">{parte.continuaAntes ? "↑" : horaDosMinutos(parte.inicio)}</span>
      <span className={baixo ? "truncate" : "min-h-0 break-words"}>{parte.evento.titulo}</span>
    </div>
  );
}

/** Uma linha da lista por dia (celular e o dia escolhido na Lista). */
export function LinhaDeEvento({ evento, data, parte }: Linha) {
  return (
    <li className={`my-1.5 rounded-r-[3px] px-2.5 py-1.5 text-[0.875rem] ${VISUAL}`}>
      <span className="sr-only">Agenda: </span>
      <span className="block leading-snug">{evento.titulo}</span>
      <span className="text-[0.75rem] text-grafite tabular-nums">
        {parte ? horario(parte) : (horarioNoTopo(evento, data) ?? "dia inteiro")}
        {evento.livre && ", livre"}
      </span>
    </li>
  );
}

export function MarcaDeFeriado({ nome }: { nome?: string }) {
  if (!nome) return null;
  return (
    <span title={`Feriado: ${nome}`} className="min-w-0 truncate text-[0.75rem] text-foco">
      <span className="sr-only">Feriado: </span>
      {nome}
    </span>
  );
}

/** Só fala quando há algo a fazer ou a saber. Sem Google configurado, silêncio. */
export function AvisoDaAgenda({ agenda }: { agenda: RespostaAgenda | null }) {
  if (!agenda) return null;
  const texto =
    agenda.estado === "expirada" ? (
      <>
        A conexão com o Google Agenda expirou.{" "}
        <a href="/agenda" className="underline underline-offset-[3px] hover:text-tinta">
          Reconectar
        </a>
      </>
    ) : agenda.estado === "indisponivel" ? (
      "O Google Agenda não respondeu: os compromissos não estão aqui."
    ) : agenda.desatualizada && agenda.atualizadoEm ? (
      `O Google Agenda não respondeu: compromissos lidos às ${new Date(agenda.atualizadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
    ) : agenda.incompleta ? (
      "Há compromissos demais neste período: alguns não aparecem."
    ) : null;
  if (!texto) return null;
  return (
    <p role="status" className="mb-4 text-[0.875rem] text-grafite">
      {texto}
    </p>
  );
}
