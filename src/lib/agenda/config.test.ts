import { afterEach, expect, it, vi } from "vitest";
import { configGoogle, hostPermitido, urlDeRetorno } from "./config";

afterEach(() => vi.unstubAllEnvs());

it("aceita este aparelho e o endereço de JARVIS_URL; recusa o resto", () => {
  vi.stubEnv("JARVIS_URL", "https://jarvis.exemplo.ts.net");
  for (const h of ["localhost:3000", "127.0.0.1", "[::1]:3000", "jarvis.exemplo.ts.net"]) expect(hostPermitido(h)).toBe(true);
  for (const h of [null, "", "exemplo.invalid", "localhost.exemplo.invalid", "127.0.0.1.exemplo.invalid:3000", "outro.ts.net"]) {
    expect(hostPermitido(h)).toBe(false);
  }
  expect(urlDeRetorno()).toBe("https://jarvis.exemplo.ts.net/api/agenda/retorno");
});

it("precisa do ID e do segredo", () => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", " ");
  expect(configGoogle()).toBeNull();
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "s");
  expect(configGoogle()).toEqual({ clientId: "id", clientSecret: "s" });
});

it("JARVIS_URL sem http:// ou quebrada cai no padrão", () => {
  const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const v of ["localhost:3134", "ftp://localhost", "://"]) {
    vi.stubEnv("JARVIS_URL", v);
    expect(urlDeRetorno()).toBe("http://localhost:3000/api/agenda/retorno");
  }
  expect(aviso).toHaveBeenCalledTimes(3);
  aviso.mockRestore();
});
