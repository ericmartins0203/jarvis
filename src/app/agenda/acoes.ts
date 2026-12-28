"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { motivoDaRecusa } from "@/lib/acesso";
import { decifrar } from "@/lib/agenda/cifra";
import { configGoogle, urlBase, urlDeRetorno } from "@/lib/agenda/config";
import { apagarConexao, lerConexao } from "@/lib/agenda/conexao";
import { esquecerAgenda } from "@/lib/agenda/fonte";
import { registrar } from "@/lib/agenda/leitor";
import { novoPedido, revogar, urlDeConsentimento } from "@/lib/agenda/oauth";
import { COOKIE, opcoesDoCookie } from "@/lib/agenda/pedido";
import { modoDemo } from "@/lib/tarefas/fonte";

export async function conectarAgenda(): Promise<void> {
  const config = configGoogle();
  if (!config || modoDemo()) redirect("/agenda");
  // O cookie vale só para o endereço em que foi criado, e o Google volta para JARVIS_URL.
  if ((await headers()).get("host") !== urlBase().host) redirect("/agenda?r=endereco");
  const { state, verifier, challenge } = novoPedido();
  (await cookies()).set(COOKIE, `${state}.${verifier}`, opcoesDoCookie());
  redirect(urlDeConsentimento({ clientId: config.clientId, redirectUri: urlDeRetorno(), state, challenge }));
}

/** Apaga daqui primeiro, sempre; depois tenta avisar o Google. */
export async function desconectarAgenda(): Promise<void> {
  if (modoDemo()) redirect("/agenda");
  if (motivoDaRecusa(await headers())) redirect("/agenda?r=endereco");
  let resultado = "falha-desconectar";
  try {
    const c = await lerConexao();
    await apagarConexao();
    esquecerAgenda();
    resultado = "desconectada";
    const config = configGoogle();
    if (c && config) {
      const revogou = await revogar(decifrar(c.tokenCifrado, config.clientSecret)).catch(() => false);
      if (!revogou) resultado = "sem-revogar";
    } else if (c) resultado = "sem-revogar";
  } catch (erro) {
    registrar(erro);
    // Já apagada daqui, mas o token não deu para ler (o segredo mudou): resta revogar à mão.
    if (resultado === "desconectada") resultado = "sem-revogar";
  }
  redirect(`/agenda?r=${resultado}`);
}
