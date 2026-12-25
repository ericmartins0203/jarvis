// O OAuth do Google (fluxo de aplicativo web, com PKCE), por fetch direto.

import { createHash, randomBytes } from "node:crypto";
import type { ConfigGoogle } from "./config";

/** Só leitura: as agendas próprias (a principal) e as públicas (os feriados). */
export const ESCOPO_AGENDA = "https://www.googleapis.com/auth/calendar.events.owned.readonly";
export const ESCOPO_FERIADOS = "https://www.googleapis.com/auth/calendar.events.public.readonly";

const AUTORIZAR = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOGAR = "https://oauth2.googleapis.com/revoke";
const LIMITE_MS = 5_000;

export type Buscar = typeof fetch;

/**
 * Falha ao falar com o Google. Leva só a etapa, o status e o código curto do
 * erro: nunca o corpo, a URL ou cabeçalhos, que podem ter token.
 */
export class ErroGoogle extends Error {
  constructor(
    readonly etapa: string,
    readonly status?: number,
    readonly codigo?: string,
  ) {
    super(["Google", etapa, status, codigo].filter(Boolean).join(" "));
    this.name = "ErroGoogle";
  }
}

export function novoPedido(): { state: string; verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  return {
    state: randomBytes(32).toString("base64url"),
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function urlDeConsentimento(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const u = new URL(AUTORIZAR);
  u.search = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: `${ESCOPO_AGENDA} ${ESCOPO_FERIADOS}`,
    // Os dois juntos garantem um refresh token também ao reconectar.
    access_type: "offline",
    prompt: "consent",
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
  }).toString();
  return u.href;
}

async function pedirToken(etapa: string, campos: Record<string, string>, buscar: Buscar) {
  let r: Response;
  let corpo: Record<string, unknown> | null;
  try {
    r = await buscar(TOKEN, {
      method: "POST",
      body: new URLSearchParams(campos),
      cache: "no-store",
      signal: AbortSignal.timeout(LIMITE_MS),
    });
    corpo = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  } catch {
    throw new ErroGoogle(etapa, undefined, "rede");
  }
  if (!r.ok) {
    // Só códigos no formato do OAuth ("invalid_grant"); o resto não entra na mensagem.
    const codigo = typeof corpo?.error === "string" && /^[a-z_]{1,40}$/.test(corpo.error) ? corpo.error : undefined;
    throw new ErroGoogle(etapa, r.status, codigo);
  }
  if (typeof corpo?.access_token !== "string") throw new ErroGoogle(etapa, r.status, "sem_access_token");
  const segundos = typeof corpo.expires_in === "number" ? corpo.expires_in : 3600;
  // Um minuto de folga, para não usar um token que vence no caminho.
  return { corpo, accessToken: corpo.access_token, expiraEm: Date.now() + (segundos - 60) * 1000 };
}

export async function trocarCodigo(
  p: ConfigGoogle & { code: string; verifier: string; redirectUri: string },
  buscar: Buscar = fetch,
): Promise<{ refreshToken: string; escopos: string[] }> {
  const { corpo } = await pedirToken(
    "troca",
    {
      grant_type: "authorization_code",
      code: p.code,
      code_verifier: p.verifier,
      redirect_uri: p.redirectUri,
      client_id: p.clientId,
      client_secret: p.clientSecret,
    },
    buscar,
  );
  if (typeof corpo.refresh_token !== "string") throw new ErroGoogle("troca", 200, "sem_refresh_token");
  return {
    refreshToken: corpo.refresh_token,
    escopos: typeof corpo.scope === "string" ? corpo.scope.split(" ").filter(Boolean) : [],
  };
}

export async function renovar(
  p: ConfigGoogle & { refreshToken: string },
  buscar: Buscar = fetch,
): Promise<{ accessToken: string; expiraEm: number }> {
  const { accessToken, expiraEm } = await pedirToken(
    "renovacao",
    { grant_type: "refresh_token", refresh_token: p.refreshToken, client_id: p.clientId, client_secret: p.clientSecret },
    buscar,
  );
  return { accessToken, expiraEm };
}

/** true se o Google confirmou (ou se o token já não valia). */
export async function revogar(token: string, buscar: Buscar = fetch): Promise<boolean> {
  try {
    const r = await buscar(REVOGAR, {
      method: "POST",
      body: new URLSearchParams({ token }),
      cache: "no-store",
      signal: AbortSignal.timeout(LIMITE_MS),
    });
    return r.ok || r.status === 400;
  } catch {
    return false;
  }
}
