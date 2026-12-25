// Contra um Postgres de verdade, com DATABASE_URL_TESTE (o CI sempre define).
// A rota de retorno é testada aqui também: a tabela tem uma linha só, e dois
// arquivos de teste em paralelo brigariam por ela.

import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/agenda/retorno/route";
import { banco } from "@/lib/banco";
import { decifrar } from "./cifra";
import { apagarConexao, lerConexao, marcarExpirada, salvarConexao } from "./conexao";
import { ESCOPO_AGENDA, ESCOPO_FERIADOS } from "./oauth";

const URL = process.env.DATABASE_URL_TESTE;

describe.skipIf(!URL)("conexão no banco", () => {
  const db = URL ? banco(URL) : (undefined as never);
  beforeEach(() => apagarConexao(db));

  it("guarda uma só, e reconectar troca o token e limpa a expiração", async () => {
    await salvarConexao("cifrado-1", ["a"], db);
    const antes = (await lerConexao(db))!;
    await marcarExpirada(antes.conectadaEm, db);
    expect((await lerConexao(db))!.expiradaEm).not.toBeNull();
    await salvarConexao("cifrado-2", ["a", "b"], db);
    expect(await lerConexao(db)).toMatchObject({ tokenCifrado: "cifrado-2", escopos: ["a", "b"], expiradaEm: null });
    await expect(
      db.$executeRawUnsafe("INSERT INTO conexao_google (id, token_cifrado, conectada_em) VALUES (2, 'x', now())"),
    ).rejects.toThrow(/conexao_google_uma_so/);
  });

  it("falha de uma conexão antiga não expira a nova", async () => {
    await salvarConexao("cifrado", ["a"], db);
    await marcarExpirada(new Date(0), db);
    expect((await lerConexao(db))!.expiradaEm).toBeNull();
  });
});

// Um Google falso no lugar do fetch, da volta até o banco.
function voltar(q: string, cookie?: string, host = "localhost:3000") {
  return GET(
    new NextRequest(`http://0.0.0.0:3000/api/agenda/retorno?${q}`, {
      headers: { host, ...(cookie ? { cookie: `jarvis-agenda=${cookie}` } : {}) },
    }),
  );
}

describe.skipIf(!URL)("retorno do Google", () => {
  const db = URL ? banco(URL) : (undefined as never);
  let escopos = "";
  const buscar = vi.fn(async () => Response.json({ access_token: "a", refresh_token: "REFRESH", scope: escopos }));

  beforeEach(async () => {
    vi.stubEnv("DATABASE_URL", URL!);
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "SEGREDO");
    vi.stubGlobal("fetch", buscar);
    buscar.mockClear();
    escopos = `${ESCOPO_AGENDA} ${ESCOPO_FERIADOS}`;
    await apagarConexao(db);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  afterAll(async () => {
    await db?.$disconnect();
  });

  it("grava o token cifrado, apaga o cookie e volta para /agenda sem o código", async () => {
    const r = await voltar("state=abc&code=CODIGO", "abc.verifier");
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("http://localhost:3000/agenda?r=ok");
    expect(r.headers.get("set-cookie")).toMatch(/jarvis-agenda=;.*Max-Age=0/);
    const c = (await lerConexao(db))!;
    expect(c.tokenCifrado).not.toContain("REFRESH");
    expect(decifrar(c.tokenCifrado, "SEGREDO")).toBe("REFRESH");
  });

  it.each([
    ["state errado", "state=xyz&code=CODIGO", "abc.verifier"],
    ["sem cookie (ou repetido)", "state=abc&code=CODIGO", undefined],
    ["sem state", "code=CODIGO", "abc.verifier"],
  ])("%s: não troca o código nem grava", async (_nome, q, cookie) => {
    expect((await voltar(q, cookie)).headers.get("location")).toMatch(/r=invalido$/);
    expect(buscar).not.toHaveBeenCalled();
    expect(await lerConexao(db)).toBeNull();
  });

  it("recusa, permissão desmarcada e outro endereço não gravam", async () => {
    expect((await voltar("state=abc&error=access_denied", "abc.v")).headers.get("location")).toMatch(/r=negado$/);
    escopos = ESCOPO_FERIADOS;
    expect((await voltar("state=abc&code=C", "abc.v")).headers.get("location")).toMatch(/r=sem-permissao$/);
    expect((await voltar("state=abc&code=C", "abc.v", "exemplo.invalid")).status).toBe(403);
    expect(await lerConexao(db)).toBeNull();
  });
});
