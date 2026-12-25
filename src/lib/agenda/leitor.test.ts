import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cifrar } from "./cifra";
import type { Conexao } from "./conexao";
import { criarLeitor } from "./leitor";
import { ESCOPO_AGENDA, ESCOPO_FERIADOS } from "./oauth";

const I = { de: "2026-12-21", ate: "2026-12-27" };
const MIN = 60_000;

/** Um Google de mentira: `falha` decide o status de cada pedido. */
function montar(d: { conexao?: Partial<Conexao> | null; config?: null } = {}) {
  let conexao: Conexao | null =
    d.conexao === null
      ? null
      : { tokenCifrado: cifrar("REFRESH", "SEGREDO"), escopos: [ESCOPO_AGENDA, ESCOPO_FERIADOS], conectadaEm: new Date(1000), expiradaEm: null, ...d.conexao };
  const g = { token: 200, eventos: 200, feriados: 200, tempo: 0, espera: undefined as Promise<void> | undefined };
  const buscar = vi.fn<typeof fetch>(async (url) => {
    const u = String(url);
    if (u.includes("/token")) {
      return g.token === 200 ? Response.json({ access_token: "ACESSO", expires_in: 3600 }) : Response.json({ error: g.token === 400 ? "invalid_grant" : "x" }, { status: g.token });
    }
    if (u.includes("holiday")) return Response.json({ items: [{ start: { date: "2026-12-25" }, summary: "Natal" }] }, { status: g.feriados });
    await g.espera;
    return Response.json(
      { items: [{ id: "e", summary: "TITULO", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } }] },
      { status: g.eventos },
    );
  });
  const marcarExpirada = vi.fn(async () => {});
  const leitor = criarLeitor({
    config: () => (d.config === null ? null : { clientId: "id", clientSecret: "SEGREDO" }),
    fuso: () => "America/Sao_Paulo",
    lerConexao: async () => conexao,
    marcarExpirada,
    buscar,
    agora: () => Date.now() + g.tempo,
  });
  const chamadas = (trecho: string) => buscar.mock.calls.filter(([u]) => String(u).includes(trecho)).length;
  return { g, buscar, marcarExpirada, leitor, chamadas, conectar: (c: Conexao | null) => (conexao = c) };
}

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  // Em nenhum caminho o log pode levar token, segredo ou título.
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/ACESSO|REFRESH|SEGREDO|TITULO/);
  log.mockRestore();
});

describe("leitor da agenda", () => {
  it("sem configuração ou sem conexão, não usa a rede", async () => {
    const a = montar({ config: null });
    expect((await a.leitor.carregar(I)).estado).toBe("nao-configurada");
    const b = montar({ conexao: null });
    expect((await b.leitor.carregar(I)).estado).toBe("desconectada");
    expect(a.buscar.mock.calls.length + b.buscar.mock.calls.length).toBe(0);
  });

  it("lê eventos e feriados, e guarda por 2 minutos", async () => {
    const { leitor, g, chamadas } = montar();
    expect(await leitor.carregar(I)).toMatchObject({ estado: "conectada", eventos: [{ titulo: "TITULO" }], feriados: [{ data: "2026-12-25" }] });
    await leitor.carregar(I);
    expect(chamadas("/primary/")).toBe(1);
    g.tempo = 3 * MIN;
    await leitor.carregar(I);
    // Eventos de novo; o token de acesso e os feriados ainda valem.
    expect([chamadas("/primary/"), chamadas("/token"), chamadas("holiday")]).toEqual([2, 1, 1]);
  });

  it("dois pedidos ao mesmo tempo viram um só", async () => {
    const { leitor, chamadas } = montar();
    await Promise.all([leitor.carregar(I), leitor.carregar(I)]);
    expect(chamadas("/primary/")).toBe(1);
  });

  it("com o Google fora do ar, serve os últimos dados e não expira a conexão", async () => {
    const { leitor, g, marcarExpirada } = montar();
    await leitor.carregar(I);
    g.tempo = 3 * MIN;
    g.eventos = 503;
    expect(await leitor.carregar(I)).toMatchObject({ estado: "conectada", desatualizada: true, eventos: [{ id: "e" }] });
    g.tempo = 25 * 60 * MIN;
    expect(await leitor.carregar(I)).toMatchObject({ estado: "indisponivel", eventos: [] });
    expect(marcarExpirada).not.toHaveBeenCalled();
  });

  it("invalid_grant marca a conexão como expirada", async () => {
    const { leitor, g, marcarExpirada } = montar();
    g.token = 400;
    expect((await leitor.carregar(I)).estado).toBe("expirada");
    expect(marcarExpirada).toHaveBeenCalledWith(new Date(1000));
  });

  it("segredo trocado no .env também pede para reconectar", async () => {
    const { leitor } = montar({ conexao: { tokenCifrado: cifrar("REFRESH", "outro") } });
    expect((await leitor.carregar(I)).estado).toBe("expirada");
  });

  it("feriados que falham, ou sem permissão, não derrubam os eventos", async () => {
    const a = montar();
    a.g.feriados = 403;
    expect(await a.leitor.carregar(I)).toMatchObject({ estado: "conectada", eventos: [{ id: "e" }], feriados: [] });
    const b = montar({ conexao: { escopos: [ESCOPO_AGENDA] } });
    expect((await b.leitor.carregar(I)).feriados).toEqual([]);
    expect(b.chamadas("holiday")).toBe(0);
  });

  it("401 nos eventos: renova o token uma vez e desiste", async () => {
    const { leitor, g, chamadas } = montar();
    g.eventos = 401;
    expect((await leitor.carregar(I)).estado).toBe("indisponivel");
    expect([chamadas("/token"), chamadas("/primary/")]).toEqual([2, 2]);
  });

  it("resposta que chega depois de desconectar não aparece nem fica guardada", async () => {
    const { leitor, g, conectar } = montar();
    let soltar = () => {};
    g.espera = new Promise((r) => (soltar = r));
    const pedido = leitor.carregar(I);
    await vi.waitFor(() => expect(g.espera).toBeDefined());
    await new Promise((r) => setTimeout(r, 5));
    conectar(null);
    leitor.esquecer();
    soltar();
    expect(await pedido).toMatchObject({ estado: "desconectada", eventos: [] });
    expect((await leitor.carregar(I)).estado).toBe("desconectada");
  });

  it("desconectar durante a leitura do banco não usa a conexão antiga", async () => {
    const { leitor, buscar, conectar } = montar();
    const pedido = leitor.carregar(I); // já leu a conexão, mas ainda não continuou
    conectar(null);
    leitor.esquecer();
    expect((await pedido).estado).toBe("desconectada");
    expect(buscar).not.toHaveBeenCalled();
  });

  it("feriado que não responde não segura os compromissos", async () => {
    const { leitor, buscar } = montar();
    const normal = buscar.getMockImplementation()!;
    buscar.mockImplementation((u, o) =>
      String(u).includes("holiday")
        ? new Promise((_, nao) => o!.signal!.addEventListener("abort", () => nao(o!.signal!.reason)))
        : normal(u, o),
    );
    const t = performance.now();
    expect(await leitor.carregar(I)).toMatchObject({ estado: "conectada", eventos: [{ id: "e" }], feriados: [] });
    expect(performance.now() - t).toBeLessThan(3_000);
  });

  it("banco fora do ar vira indisponível", async () => {
    const leitor = criarLeitor({
      config: () => ({ clientId: "id", clientSecret: "SEGREDO" }),
      fuso: () => "UTC",
      lerConexao: async () => {
        throw new Error("postgresql://jarvis:SEGREDO@db");
      },
      marcarExpirada: async () => {},
    });
    expect((await leitor.carregar(I)).estado).toBe("indisponivel");
  });
});
