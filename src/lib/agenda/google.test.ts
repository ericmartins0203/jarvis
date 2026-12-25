import { expect, it, vi } from "vitest";
import { AGENDA_DE_FERIADOS, listarEventos } from "./google";

const pedido = { accessToken: "ACESSO", calendarId: "primary", de: "2026-12-21", ate: "2026-12-27" };

it("segue as páginas e pede com folga de um dia, sem descrição nem local", async () => {
  const buscar = vi.fn<typeof fetch>(async (u) =>
    Response.json(new URL(String(u)).searchParams.has("pageToken") ? { items: [{ id: "2" }] } : { items: [{ id: "1" }], nextPageToken: "p2" }),
  );
  expect(await listarEventos({ ...pedido, buscar })).toEqual({ itens: [{ id: "1" }, { id: "2" }], incompleta: false });
  const q = new URL(String(buscar.mock.calls[0][0])).searchParams;
  expect(Object.fromEntries(q)).toMatchObject({ timeMin: "2026-12-20T00:00:00Z", timeMax: "2026-12-29T00:00:00Z", singleEvents: "true" });
  expect(q.get("fields")).not.toMatch(/description|location|email/);
});

it("para em 10 páginas e avisa", async () => {
  const buscar = vi.fn<typeof fetch>(async () => Response.json({ items: [{ id: "x" }], nextPageToken: "mais" }));
  const r = await listarEventos({ ...pedido, buscar });
  expect(r.incompleta).toBe(true);
  expect(buscar).toHaveBeenCalledTimes(10);
});

it("codifica o # do endereço da agenda de feriados", async () => {
  const buscar = vi.fn<typeof fetch>(async () => Response.json({}));
  await listarEventos({ ...pedido, calendarId: AGENDA_DE_FERIADOS, buscar });
  const u = new URL(String(buscar.mock.calls[0][0]));
  expect(u.pathname).toContain("pt-br.brazilian%23holiday%40group.v.calendar.google.com/events");
  expect(u.hash).toBe("");
});

it("prazo estourado e erro do Google viram ErroGoogle sem o token", async () => {
  const lento = vi.fn<typeof fetch>((_u, o) => new Promise((_, nao) => o!.signal!.addEventListener("abort", () => nao(o!.signal!.reason))));
  await expect(listarEventos({ ...pedido, prazo: AbortSignal.timeout(10), buscar: lento })).rejects.toThrow("Google eventos rede");
  const negado = vi.fn<typeof fetch>(async () => Response.json({ error: { message: "ACESSO" } }, { status: 403 }));
  await expect(listarEventos({ ...pedido, buscar: negado })).rejects.toThrow(/^Google eventos 403$/);
});
