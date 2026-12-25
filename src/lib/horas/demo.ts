// O registro e as horas da demo: tudo fictício, em volta do dia em que o
// servidor subiu. Os eventos passam pela mesma conta do registro de verdade.

import type { EventoDeAtividade } from "../../../atividade/calculo.mjs";
import { diaDaSemana, diasEntre, inicioDaSemana, somarDias } from "../tarefas/datas";
import { temposDaSemana, type Registro } from "./registro";
import { HorasEmMemoria } from "./repositorio-memoria";

const DIAS_ANTES = 9;

/** Os turnos de cada dia, em horas do dia: projeto, começo e fim. Um dia útil diferente do outro. */
const TURNOS: [projeto: string, de: number, ate: number][][] = [
  [["app-academia", 9, 11.6], ["site-trigo-bom", 13.5, 16.2]],
  [["site-trigo-bom", 9.2, 12], ["portfolio", 14, 15.4], ["app-academia", 15.5, 17.2]],
  [["app-academia", 8.8, 12.1], ["estudo-ia", 14, 15.3]],
  [["site-trigo-bom", 9.5, 11.2], ["app-academia", 13.4, 17]],
  [["portfolio", 9, 10.2], ["site-trigo-bom", 10.3, 12.4], ["estudo-ia", 16, 17.1]],
];

function eventosDaDemo(primeiroDia: string, ate: string): EventoDeAtividade[] {
  const eventos: EventoDeAtividade[] = [];
  for (let dia = primeiroDia; dia <= ate; dia = somarDias(dia, 1)) {
    const semana = diaDaSemana(dia);
    if (semana === 0 || semana === 6) continue;
    const meiaNoite = Date.parse(`${dia}T00:00:00-03:00`);
    for (const [projeto, de, fim] of TURNOS[semana - 1]) {
      const [a, b] = [meiaNoite + de * 3_600_000, meiaNoite + fim * 3_600_000];
      const sessao = `${dia} ${projeto}`;
      for (let instante = a; instante < b; instante += 9 * 60_000) {
        eventos.push({ instante, evento: instante === a ? "SessionStart" : "PostToolUse", sessao, projeto });
      }
      eventos.push({ instante: b, evento: "SessionEnd", sessao, projeto });
    }
  }
  return eventos;
}

export class DemoDeHoras {
  private readonly primeiroDia: string;
  readonly repositorio: HorasEmMemoria;

  constructor(
    private readonly hoje: string,
    agora: number,
    private readonly fuso: string,
  ) {
    this.primeiroDia = somarDias(hoje, -DIAS_ANTES);
    // Os dois últimos dias com registro esperam a decisão; os de antes já foram confirmados.
    const tempos = this.registro([inicioDaSemana(this.primeiroDia), inicioDaSemana(somarDias(hoje, -2)), inicioDaSemana(hoje)], agora).tempos;
    const dias = [...new Set(tempos.map((t) => t.data).filter((d) => d < hoje))].sort();
    const esperando = dias.slice(-2);
    this.repositorio = new HorasEmMemoria([
      ...tempos.filter((t) => t.data < hoje && !esperando.includes(t.data)).map((t) => ({ ...t, origem: "sugestao" as const })),
      { data: dias.at(-3)!, projeto: "site-trigo-bom", minutos: 45, nota: "Reunião de alinhamento", origem: "manual" },
      // No mesmo dia e projeto de uma sugestão: a tela avisa que somaria em dobro.
      { data: esperando[0], projeto: tempos.find((t) => t.data === esperando[0])!.projeto, minutos: 50, origem: "timer" },
    ]);
  }

  registro(segundas: string[], agora: number): Registro {
    // Um dia a mais que hoje, se o servidor virar a noite.
    const ate = somarDias(this.hoje, Math.max(0, diasEntre(this.hoje, new Date(agora).toISOString().slice(0, 10))));
    const eventos = eventosDaDemo(this.primeiroDia, ate);
    const unicas = [...new Set(segundas)];
    return { estado: "ligado", ilegiveis: 0, tempos: unicas.flatMap((s) => temposDaSemana(eventos, s, agora, this.fuso)) };
  }
}
