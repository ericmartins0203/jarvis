// O pedido de conexão em andamento, num cookie que só o retorno lê: o `state`
// prova que a volta do Google é de um pedido feito aqui, e o `verifier` é do PKCE.

import { timingSafeEqual } from "node:crypto";
import { CAMINHO_DE_RETORNO, urlBase } from "./config";

export const COOKIE = "jarvis-agenda";

export function opcoesDoCookie() {
  return {
    httpOnly: true,
    // Lax: com Strict o navegador não mandaria o cookie na volta do Google.
    sameSite: "lax" as const,
    secure: urlBase().protocol === "https:",
    path: CAMINHO_DE_RETORNO,
    maxAge: 600,
  };
}

/** O verifier, se o `state` da volta bate com o do cookie. */
export function conferirPedido(cookie: string | undefined, state: string | null): string | null {
  const [esperado, verifier] = (cookie ?? "").split(".");
  if (!esperado || !verifier || !state) return null;
  const a = Buffer.from(esperado);
  const b = Buffer.from(state);
  return a.length === b.length && timingSafeEqual(a, b) ? verifier : null;
}
