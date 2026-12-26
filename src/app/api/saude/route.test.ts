import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

it("CA-03: diz só se o app e o banco estão de pé", async () => {
  vi.stubEnv("DATABASE_URL", "");
  const fora = await GET();
  expect(fora.status).toBe(503);
  expect(await fora.json()).toEqual({ app: "ok", banco: "fora" });

  vi.stubEnv("JARVIS_DEMO", "1");
  const demo = await GET();
  expect(demo.status).toBe(200);
  expect(await demo.json()).toEqual({ app: "ok", banco: "demo" });
});

it("CA-03: com o banco fora do ar, não conta o motivo", async () => {
  // Porta 1: ninguém escuta. O endereço e a senha não podem aparecer na resposta.
  vi.stubEnv("DATABASE_URL", "postgresql://jarvis:senhaficticia@127.0.0.1:1/jarvis");
  const erro = vi.spyOn(console, "error").mockImplementation(() => {});
  const r = await GET();
  expect(r.status).toBe(503);
  expect(await r.text()).toBe('{"app":"ok","banco":"fora"}');
  erro.mockRestore();
});
