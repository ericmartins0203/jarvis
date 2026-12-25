// A agenda da demo: compromissos fictícios em volta de hoje. Nunca chama o Google.

import { somarDias } from "../tarefas/datas";
import { noIntervalo } from "./converter";
import type { Evento, Intervalo, RespostaAgenda } from "./tipos";

export function agendaDaDemo(hoje: string, i: Intervalo): RespostaAgenda {
  const com = (id: string, titulo: string, dia: number, horaInicio: string, horaFim: string, fim = dia): Evento => ({
    id: `demo-${id}`,
    titulo,
    diaInteiro: false,
    livre: false,
    inicio: somarDias(hoje, dia),
    fim: somarDias(hoje, fim),
    horaInicio,
    horaFim,
  });
  const inteiro = (id: string, titulo: string, de: number, ate = de): Evento => ({
    id: `demo-${id}`,
    titulo,
    diaInteiro: true,
    livre: false,
    inicio: somarDias(hoje, de),
    fim: somarDias(hoje, ate),
  });

  return {
    estado: "demo",
    eventos: noIntervalo(
      [
        com("alinhamento", "Alinhamento com a padaria", -1, "11:00", "12:00"),
        com("reuniao", "Reunião com a academia", 0, "09:30", "10:15"),
        com("mentoria", "Mentoria de portfólio", 0, "15:00", "16:00"),
        com("deploy", "Janela de deploy da academia", 1, "22:30", "01:00", 2),
        com("cafe", "Café com a comunidade de IA", 2, "09:00", "10:30"),
        inteiro("entrega", "Entrega do cardápio", 3),
        inteiro("evento", "Conferência de front-end", 5, 7),
      ],
      i,
    ),
    feriados: [{ data: somarDias(hoje, 4), nome: "Feriado fictício" }].filter((f) => f.data >= i.de && f.data <= i.ate),
    desatualizada: false,
    incompleta: false,
  };
}
