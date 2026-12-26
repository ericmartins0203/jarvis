import { NextResponse, type NextRequest } from "next/server";
import { motivoDaRecusa } from "@/lib/acesso";
import { urlBase } from "@/lib/agenda/config";

/**
 * O porteiro: páginas, APIs, Server Actions (que são POST na página) e arquivos
 * do build. Confere o dono, na VPS, e o endereço, sempre: sem isso, um site
 * aberto no navegador poderia apontar o próprio domínio para cá (DNS rebinding).
 *
 * Sem `matcher`, de propósito: caminho que fica de fora é caminho sem porteiro.
 */
export function proxy(pedido: NextRequest) {
  // A única porta aberta: o healthcheck do container não tem identidade, e a resposta não tem dado.
  if (pedido.nextUrl.pathname === "/api/saude") return NextResponse.next();

  const motivo = motivoDaRecusa(pedido.headers);
  if (!motivo) return NextResponse.next();
  // Só quem já provou ser o dono, ou está neste aparelho, fica sabendo o endereço.
  const texto = {
    "nao-e-o-dono": "Este JARVIS só abre para o dono. Se é você, confira a JARVIS_DONO no .env (docs/vps.md).",
    "falta-dono": "Falta a JARVIS_DONO no .env: em https, o JARVIS só abre para o dono (docs/vps.md).",
    endereco: `Endereço não permitido. Abra o JARVIS por ${urlBase().origin}`,
  }[motivo];
  return new Response(`${texto}\n`, {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
