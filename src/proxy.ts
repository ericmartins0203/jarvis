import { NextResponse, type NextRequest } from "next/server";
import { motivoDaRecusa } from "@/lib/acesso";
import { urlBase } from "@/lib/agenda/config";

let avisouNoLog = false;

/**
 * O porteiro: páginas, APIs, Server Actions (que são POST na página) e arquivos
 * do build. Confere o dono, na VPS, e o endereço, sempre: sem isso, um site
 * aberto no navegador poderia apontar o próprio domínio para cá (DNS rebinding).
 *
 * Sem `matcher` e sem exceção por caminho, de propósito. O Next limpa o endereço
 * antes de chegar aqui (tira `.rsc` e `/_next/data`), mas roteia pelo original:
 * liberar um caminho libera também os que se parecem com ele.
 */
export function proxy(pedido: NextRequest) {
  const motivo = motivoDaRecusa(pedido.headers);
  if (!motivo) return NextResponse.next();
  // Só quem já provou ser o dono, ou está neste aparelho, fica sabendo o endereço.
  const texto = {
    "nao-e-o-dono": "Este JARVIS só abre para o dono. Se é você, confira a JARVIS_DONO no .env (docs/vps.md).",
    "falta-dono": "Falta a JARVIS_DONO no .env: em https, o JARVIS só abre para o dono (docs/vps.md).",
    endereco: `Endereço não permitido. Abra o JARVIS por ${urlBase().origin}`,
  }[motivo];
  if (motivo === "falta-dono" && !avisouNoLog) {
    // O healthcheck também é recusado, e o `docker compose up --wait` só diz "unhealthy".
    avisouNoLog = true;
    console.error(`[jarvis] ${texto}`);
  }
  return new Response(`${texto}\n`, {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
