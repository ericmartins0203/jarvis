import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as porteiro from "./proxy";

const DONO = "dona@exemplo.invalid";
const ENDERECO = "https://jarvis.exemplo.ts.net:8443";
const HOST = "jarvis.exemplo.ts.net:8443";
const CAMINHOS = ["/", "/tarefas", "/horas?semana=2026-12-21", "/agenda", "/api/tarefas", "/api/agenda?de=2026-12-21&ate=2026-12-27", "/api/agenda/retorno?code=x", "/_next/static/chunks/a.js", "/_next/data/x/tarefas.json", "/tarefas.rsc", "/api/saude", "/favicon.ico", "/nao-existe"];

type Opcoes = { method?: string; headers?: Record<string, string> | [string, string][] };
const pedir = (caminho: string, opcoes: Opcoes = {}) => porteiro.proxy(new NextRequest(new URL(caminho, "http://127.0.0.1:3000"), opcoes));
const passou = (r: Response) => r.headers.get("x-middleware-next") === "1";

async function recusou(r: Response, texto: string) {
  expect(r.status).toBe(403);
  expect(passou(r)).toBe(false);
  const corpo = await r.text();
  expect(corpo).toContain(texto);
  return corpo;
}

const log = vi.spyOn(console, "error").mockImplementation(() => {});
afterEach(() => vi.unstubAllEnvs());

describe("sem JARVIS_DONO, no notebook e na demo", () => {
  it("CA-04: passa este aparelho e o endereço de JARVIS_URL; o resto leva 403 e o endereço certo", async () => {
    vi.stubEnv("JARVIS_URL", "http://jarvis.local:3100");
    for (const caminho of CAMINHOS) {
      for (const host of ["localhost:3000", "127.0.0.1:3000", "jarvis.local:3100"]) expect(passou(pedir(caminho, { headers: { host } }))).toBe(true);
    }
    for (const host of ["exemplo.invalid", "127.0.0.1.exemplo.invalid:3000", "outro.ts.net"]) {
      await recusou(pedir("/horas", { headers: { host } }), "http://jarvis.local:3100");
    }
  });

  it("CA-04: a demo abre em https sem dono, e o cabeçalho de identidade não faz diferença", () => {
    vi.stubEnv("JARVIS_URL", ENDERECO);
    vi.stubEnv("JARVIS_DEMO", "1");
    expect(passou(pedir("/", { headers: { host: HOST } }))).toBe(true);
    expect(passou(pedir("/", { headers: { host: HOST, "tailscale-user-login": "outra@exemplo.invalid" } }))).toBe(true);
  });

  it("CA-10: em https e fora da demo, recusa tudo e diz qual variável falta", async () => {
    vi.stubEnv("JARVIS_URL", ENDERECO);
    for (const dono of ["", "   "]) {
      vi.stubEnv("JARVIS_DONO", dono);
      for (const caminho of CAMINHOS) {
        const corpo = await recusou(pedir(caminho, { headers: { host: HOST, "tailscale-user-login": DONO } }), "Falta a JARVIS_DONO");
        expect(corpo).not.toContain("exemplo");
      }
    }
    // O healthcheck só diz "unhealthy": o motivo precisa estar no log, uma vez.
    expect(log.mock.calls).toEqual([[expect.stringContaining("Falta a JARVIS_DONO")]]);
  });

  it("CA-10: sem variável nenhuma, um proxy em https à frente do app também é recusado", async () => {
    const doFunnel = { host: "localhost", "x-forwarded-proto": "https", "tailscale-funnel-request": "?1" };
    for (const caminho of CAMINHOS) await recusou(pedir(caminho, { headers: doFunnel }), "Falta a JARVIS_DONO");
    // O Next preenche este cabeçalho sozinho, com http, em todo pedido direto.
    expect(passou(pedir("/", { headers: { host: "localhost:3000", "x-forwarded-proto": "http" } }))).toBe(true);
    vi.stubEnv("JARVIS_DEMO", "1");
    expect(passou(pedir("/", { headers: doFunnel }))).toBe(true);
  });
});

describe("com JARVIS_DONO, na VPS", () => {
  beforeEach(() => {
    vi.stubEnv("JARVIS_URL", ENDERECO);
    vi.stubEnv("JARVIS_DONO", DONO);
  });

  it("CA-02: sem o cabeçalho ou com outro login, página, API, arquivo e gravação levam 403 sem dado", async () => {
    const intrusos: Record<string, string>[] = [
      {},
      { "tailscale-user-login": "" },
      { "tailscale-user-login": "outra@exemplo.invalid" },
      { "tailscale-user-login": `${DONO}.exemplo.invalid` },
      { "tailscale-user-login": `x${DONO}` },
      { "tailscale-user-login": `outra@exemplo.invalid, ${DONO}` },
      { "tailscale-user-login": `${DONO}, ${DONO}` },
      { "tailscale-user-name": DONO, "x-forwarded-user": DONO, authorization: `Basic ${btoa(`${DONO}:x`)}` },
    ];
    for (const caminho of CAMINHOS) {
      for (const host of [HOST, "localhost:3000", "127.0.0.1:3000", "exemplo.invalid"]) {
        for (const method of ["GET", "POST"]) {
          for (const intruso of intrusos) {
            const corpo = await recusou(pedir(caminho, { method, headers: { host, "next-action": "40abc", ...intruso } }), "só abre para o dono");
            // Nem o dono, nem o endereço: quem está de fora não aprende nada.
            expect(corpo).not.toMatch(/exemplo|https?:/);
          }
        }
      }
    }
  });

  it("CA-02: o cabeçalho repetido não passa, mesmo que um deles seja o certo", async () => {
    const headers: [string, string][] = [["host", HOST], ["tailscale-user-login", "outra@exemplo.invalid"], ["tailscale-user-login", DONO]];
    await recusou(pedir("/", { headers }), "só abre para o dono");
  });

  it("CA-05: o que chega pelo Funnel, que não traz login, leva 403", async () => {
    await recusou(pedir("/", { headers: { host: HOST, "tailscale-funnel-request": "?1", "x-forwarded-for": "203.0.113.9" } }), "só abre para o dono");
  });

  it("o dono entra em tudo, com maiúsculas ou não; por outro endereço, fica sabendo qual abrir", async () => {
    for (const login of [DONO, "Dona@Exemplo.invalid"]) {
      for (const caminho of CAMINHOS) expect(passou(pedir(caminho, { headers: { host: HOST, "tailscale-user-login": login } }))).toBe(true);
    }
    await recusou(pedir("/", { headers: { host: "exemplo.invalid", "tailscale-user-login": DONO } }), ENDERECO);
  });
});

// O que o Next faz com o endereço antes de chamar o porteiro só o app inteiro mostra: é o CI que prova.
it("CA-03: sem matcher, o Next chama o porteiro para todo caminho", () => {
  expect(porteiro).not.toHaveProperty("config");
});
