import { NextResponse, type NextRequest } from "next/server";
import { motivoDaRecusa } from "@/lib/acesso";
import { cifrar } from "@/lib/agenda/cifra";
import { configGoogle, urlBase, urlDeRetorno } from "@/lib/agenda/config";
import { salvarConexao } from "@/lib/agenda/conexao";
import { esquecerAgenda } from "@/lib/agenda/fonte";
import { registrar } from "@/lib/agenda/leitor";
import { ESCOPO_AGENDA, trocarCodigo } from "@/lib/agenda/oauth";
import { COOKIE, conferirPedido, opcoesDoCookie } from "@/lib/agenda/pedido";
import { modoDemo } from "@/lib/tarefas/fonte";

export const dynamic = "force-dynamic";

type Resultado = "ok" | "negado" | "sem-permissao" | "invalido" | "falha";

/** A volta do Google. Qualquer caminho termina em /agenda, sem o código na URL e sem o cookie. */
export async function GET(pedido: NextRequest) {
  if (motivoDaRecusa(pedido.headers)) return new Response("Acesso não permitido.", { status: 403 });
  const resultado = await concluir(pedido);
  const resposta = NextResponse.redirect(new URL(`/agenda?r=${resultado}`, urlBase()), 303);
  resposta.cookies.set(COOKIE, "", { ...opcoesDoCookie(), maxAge: 0 });
  resposta.headers.set("Referrer-Policy", "no-referrer");
  resposta.headers.set("Cache-Control", "no-store");
  return resposta;
}

async function concluir(pedido: NextRequest): Promise<Resultado> {
  const config = configGoogle();
  if (!config || modoDemo()) return "invalido";
  const q = pedido.nextUrl.searchParams;
  const verifier = conferirPedido(pedido.cookies.get(COOKIE)?.value, q.get("state"));
  if (!verifier) return "invalido";
  if (q.get("error")) return "negado";
  const code = q.get("code");
  if (!code) return "invalido";
  try {
    const { refreshToken, escopos } = await trocarCodigo({ ...config, code, verifier, redirectUri: urlDeRetorno() });
    // Na tela do Google dá para desmarcar permissões. Sem a da agenda, não há o que conectar.
    if (!escopos.includes(ESCOPO_AGENDA)) return "sem-permissao";
    await salvarConexao(cifrar(refreshToken, config.clientSecret), escopos);
    esquecerAgenda();
    return "ok";
  } catch (erro) {
    registrar(erro);
    return "falha";
  }
}
