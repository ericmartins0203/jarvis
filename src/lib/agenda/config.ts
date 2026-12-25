import "server-only";

/** O app aparece aqui, e é para cá que o Google volta. Sem barra no fim. */
const URL_PADRAO = "http://localhost:3000";
export const CAMINHO_DE_RETORNO = "/api/agenda/retorno";

export interface ConfigGoogle {
  clientId: string;
  clientSecret: string;
}

export function configGoogle(): ConfigGoogle | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** De JARVIS_URL, nunca do pedido: dentro do container o Next se vê como 0.0.0.0. */
export function urlBase(): URL {
  try {
    const u = new URL(process.env.JARVIS_URL?.trim() || URL_PADRAO);
    // "localhost:3000", sem o http://, é uma URL "válida" de protocolo "localhost:".
    if (u.protocol === "http:" || u.protocol === "https:") return u;
  } catch {
    // Cai no aviso.
  }
  console.warn(`[jarvis] JARVIS_URL precisa começar com http:// ou https://; usando ${URL_PADRAO}.`);
  return new URL(URL_PADRAO);
}

export function urlDeRetorno(): string {
  return new URL(CAMINHO_DE_RETORNO, urlBase()).href;
}

/**
 * Só o próprio aparelho ou o endereço de JARVIS_URL. Sem isto, um site
 * qualquer que aponte o domínio dele para 127.0.0.1 (DNS rebinding) leria a agenda.
 */
export function hostPermitido(host: string | null): boolean {
  if (!host) return false;
  if (host.toLowerCase() === urlBase().host) return true;
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
}
