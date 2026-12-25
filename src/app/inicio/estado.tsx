"use client";

import Link from "next/link";
import type { RespostaAgenda } from "@/lib/agenda/tipos";
import { horaDosMinutos } from "@/lib/tarefas/datas";

function hora(iso: string, fuso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

function estadoDaAgenda(agenda: RespostaAgenda | null, fuso: string): { texto: string; ruim?: boolean } {
  if (!agenda) return { texto: "lendo…" };
  switch (agenda.estado) {
    case "demo":
      return { texto: "fictícia, da demo" };
    case "nao-configurada":
      return { texto: "não configurada" };
    case "desconectada":
      return { texto: "desconectada" };
    case "expirada":
      return { texto: "conexão expirada", ruim: true };
    case "indisponivel":
      return { texto: "não respondeu", ruim: true };
    case "conectada": {
      const quando = agenda.atualizadoEm ? `, lida às ${hora(agenda.atualizadoEm, fuso)}` : "";
      return agenda.desatualizada ? { texto: `sem resposta agora${quando}`, ruim: true } : { texto: `conectada${quando}` };
    }
  }
}

/** O rodapé do painel: só fatos sobre a própria tela. */
export function LinhaDeEstado({ agora, agenda, lidoEm, fuso }: { agora: number | null; agenda: RespostaAgenda | null; lidoEm: string; fuso: string }) {
  const daAgenda = estadoDaAgenda(agenda, fuso);
  return (
    <footer className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.8125rem] text-grafite [grid-area:estado] lg:justify-center">
      <p>
        Agora <strong className="font-semibold text-tinta">{agora === null ? "--:--" : horaDosMinutos(agora)}</strong>
      </p>
      <p>Tarefas lidas às {hora(lidoEm, fuso)}</p>
      <p>
        <Link href="/agenda" className="inline-flex min-h-10 items-center underline underline-offset-[3px] hover:text-tinta lg:min-h-6">
          Google Agenda
        </Link>
        : <span className={daAgenda.ruim ? "text-oxido" : ""}>{daAgenda.texto}</span>
      </p>
    </footer>
  );
}
