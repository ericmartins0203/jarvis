import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

it("CA-02: a agenda confere o dono de novo, mesmo que o porteiro falhe", async () => {
  vi.stubEnv("JARVIS_DEMO", "1");
  vi.stubEnv("JARVIS_DONO", "dona@exemplo.invalid");
  const pedir = (headers: Record<string, string>) =>
    GET(new Request("http://localhost:3000/api/agenda?de=2026-12-21&ate=2026-12-27", { headers: { host: "localhost:3000", ...headers } }));
  const intruso = await pedir({});
  expect(intruso.status).toBe(403);
  expect(await intruso.json()).toEqual({ erro: "Acesso não permitido." });
  const dona = await pedir({ "tailscale-user-login": "dona@exemplo.invalid" });
  expect(dona.status).toBe(200);
  expect((await dona.json()).estado).toBe("demo");
});
