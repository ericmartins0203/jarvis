import type { EventoGoogle } from "./converter";
import { ErroGoogle, type Buscar } from "./oauth";
import { somarDias } from "../tarefas/datas";

export const AGENDA_PRINCIPAL = "primary";
/** A agenda pública "Feriados no Brasil", do próprio Google. */
export const AGENDA_DE_FERIADOS = "pt-br.brazilian#holiday@group.v.calendar.google.com";

const POR_PAGINA = 250;
const MAX_PAGINAS = 10;
const LIMITE_POR_PEDIDO_MS = 5_000;
// Descrição, local, link e e-mails de convidados não são pedidos: a tela não usa.
const CAMPOS =
  "nextPageToken,items(id,status,summary,start(date,dateTime),end(date,dateTime),transparency,eventType,attendees(self,responseStatus))";

export async function listarEventos(p: {
  accessToken: string;
  calendarId: string;
  de: string;
  ate: string;
  /** Prazo da consulta inteira, somando as páginas. */
  prazo?: AbortSignal;
  buscar?: Buscar;
}): Promise<{ itens: EventoGoogle[]; incompleta: boolean }> {
  const buscar = p.buscar ?? fetch;
  const itens: EventoGoogle[] = [];
  let pagina: string | undefined;

  for (let i = 0; i < MAX_PAGINAS; i++) {
    const u = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(p.calendarId)}/events`);
    u.search = new URLSearchParams({
      // Um dia a mais de cada lado: os limites são em UTC, e quem corta certo é o fuso local.
      timeMin: `${somarDias(p.de, -1)}T00:00:00Z`,
      timeMax: `${somarDias(p.ate, 2)}T00:00:00Z`,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: String(POR_PAGINA),
      maxAttendees: "1",
      fields: CAMPOS,
      ...(pagina ? { pageToken: pagina } : {}),
    }).toString();

    let r: Response;
    let corpo: { items?: EventoGoogle[]; nextPageToken?: string };
    try {
      const limite = AbortSignal.timeout(LIMITE_POR_PEDIDO_MS);
      r = await buscar(u, {
        headers: { Authorization: `Bearer ${p.accessToken}` },
        cache: "no-store",
        signal: p.prazo ? AbortSignal.any([limite, p.prazo]) : limite,
      });
      corpo = r.ok ? await r.json() : {};
    } catch {
      throw new ErroGoogle("eventos", undefined, "rede");
    }
    if (!r.ok) throw new ErroGoogle("eventos", r.status);
    itens.push(...(corpo.items ?? []));
    pagina = corpo.nextPageToken;
    if (!pagina) return { itens, incompleta: false };
  }
  return { itens, incompleta: true };
}
