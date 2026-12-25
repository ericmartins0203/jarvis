import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

afterEach(() => vi.unstubAllEnvs());

const pedir = (host: string) => proxy(new NextRequest("http://127.0.0.1:3000/horas", { headers: { host } }));

it("passa este aparelho e o endereço de JARVIS_URL; o resto leva 403 e o endereço certo", async () => {
  vi.stubEnv("JARVIS_URL", "https://jarvis.exemplo.ts.net");
  for (const h of ["localhost:3000", "127.0.0.1:3000", "jarvis.exemplo.ts.net"]) expect(pedir(h).headers.get("x-middleware-next")).toBe("1");
  for (const h of ["exemplo.invalid", "127.0.0.1.exemplo.invalid:3000", "outro.ts.net"]) {
    const r = pedir(h);
    expect(r.status).toBe(403);
    expect(await r.text()).toContain("https://jarvis.exemplo.ts.net");
  }
});

it("vale para páginas e APIs, não para os arquivos do build", () => {
  const passa = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
  for (const url of ["/", "/horas?semana=2026-12-21", "/tarefas", "/agenda", "/api/tarefas", "/api/agenda/retorno"]) expect(passa(url)).toBe(true);
  expect(passa("/_next/static/chunks/a.js")).toBe(false);
});
