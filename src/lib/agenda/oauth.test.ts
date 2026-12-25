import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ErroGoogle, ESCOPO_AGENDA, ESCOPO_FERIADOS, novoPedido, renovar, revogar, trocarCodigo, urlDeConsentimento } from "./oauth";

const config = { clientId: "cliente", clientSecret: "SEGREDO" };
const responder = (corpo: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(corpo, { status }));
const troca = { ...config, code: "CODIGO", verifier: "v", redirectUri: "http://localhost:3000/api/agenda/retorno" };

it("pede só leitura, com state e PKCE", () => {
  const p = novoPedido();
  expect(p.challenge).toBe(createHash("sha256").update(p.verifier).digest("base64url"));
  const q = new URL(urlDeConsentimento({ clientId: "cliente", redirectUri: troca.redirectUri, ...p })).searchParams;
  expect(q.get("scope")).toBe(`${ESCOPO_AGENDA} ${ESCOPO_FERIADOS}`);
  expect(q.get("scope")!.split(" ").every((e) => e.endsWith(".readonly"))).toBe(true);
  expect(Object.fromEntries(q)).toMatchObject({
    access_type: "offline", prompt: "consent", state: p.state, code_challenge_method: "S256", redirect_uri: troca.redirectUri,
  });
  expect(q.toString()).not.toContain(p.verifier);
});

describe("token", () => {
  it("troca o código e lê as permissões dadas", async () => {
    const buscar = responder({ access_token: "a", refresh_token: "r", expires_in: 3599, scope: ESCOPO_AGENDA });
    expect(await trocarCodigo(troca, buscar)).toEqual({ refreshToken: "r", escopos: [ESCOPO_AGENDA] });
    expect(Object.fromEntries(buscar.mock.calls[0][1]!.body as URLSearchParams)).toMatchObject({ code: "CODIGO", code_verifier: "v" });
  });
  it("sem refresh token, falha", async () => {
    await expect(trocarCodigo(troca, responder({ access_token: "a" }))).rejects.toMatchObject({ codigo: "sem_refresh_token" });
  });
  it("reconhece invalid_grant e não leva segredo na mensagem", async () => {
    const erro = await renovar(
      { ...config, refreshToken: "TOKEN" },
      responder({ error: "invalid_grant", error_description: "TOKEN SEGREDO" }, 400),
    ).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroGoogle);
    expect(erro).toMatchObject({ status: 400, codigo: "invalid_grant" });
    expect(`${erro.message}${erro.stack}${JSON.stringify(erro)}`).not.toMatch(/TOKEN|SEGREDO/);
  });
  it("código de erro fora do padrão e falha de rede não vazam", async () => {
    const estranho = await renovar({ ...config, refreshToken: "TOKEN" }, responder({ error: "x TOKEN" }, 400)).catch((e) => e);
    expect(estranho.message).toBe("Google renovacao 400");
    const rede = await trocarCodigo(troca, vi.fn(async () => { throw new Error("https://x/?code=CODIGO"); })).catch((e) => e);
    expect(rede.message).toBe("Google troca rede");
    expect(rede.cause).toBeUndefined();
  });
});

it("revogar: confirma, aceita token já inválido e não lança", async () => {
  expect(await revogar("t", responder({}))).toBe(true);
  expect(await revogar("t", responder({ error: "invalid_token" }, 400))).toBe(true);
  expect(await revogar("t", responder({}, 503))).toBe(false);
  expect(await revogar("t", vi.fn(async () => { throw new Error("rede"); }))).toBe(false);
});
