import "server-only";

import { hostPermitido, urlBase } from "@/lib/agenda/config";
import { modoDemo } from "@/lib/tarefas/modo";

export type Recusa = "falta-dono" | "nao-e-o-dono" | "endereco";

/**
 * Quem pede e por qual endereço; `null` é "pode entrar".
 *
 * Com JARVIS_DONO, só entra quem o Tailscale Serve diz ser o dono: ele apaga o
 * cabeçalho que vier forjado, e o que chega da internet (Funnel) vem sem ele.
 * Isso só vale porque o app ouve em 127.0.0.1, atrás do Serve. O Host não
 * prova nada ali, nem "localhost": quem pede é que escolhe.
 */
export function motivoDaRecusa(cabecalhos: Pick<Headers, "get">): Recusa | null {
  const dono = process.env.JARVIS_DONO?.trim().toLowerCase();
  if (dono) {
    if (cabecalhos.get("tailscale-user-login")?.toLowerCase() !== dono) return "nao-e-o-dono";
  } else if (!modoDemo() && (urlBase().protocol === "https:" || cabecalhos.get("x-forwarded-proto")?.includes("https"))) {
    // Em https, o app já saiu deste aparelho: sem dono, ficaria aberto sem ninguém notar.
    // O segundo teste pega o proxy à frente de um app sem JARVIS_URL nenhuma.
    return "falta-dono";
  }
  return hostPermitido(cabecalhos.get("host")) ? null : "endereco";
}
