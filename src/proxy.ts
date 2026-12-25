import { NextResponse, type NextRequest } from "next/server";
import { hostPermitido, urlBase } from "@/lib/agenda/config";

/**
 * Páginas, APIs e Server Actions (que são POST na página) só respondem a este
 * aparelho ou ao endereço de JARVIS_URL. Sem isto, um site aberto no navegador
 * poderia apontar o próprio domínio para cá (DNS rebinding) e ler ou mudar tudo.
 */
export function proxy(pedido: NextRequest) {
  if (hostPermitido(pedido.headers.get("host"))) return NextResponse.next();
  return new Response(`Endereço não permitido. Abra o JARVIS por ${urlBase().origin}\n`, {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// Tudo, menos os arquivos do build, que não têm dado nenhum.
export const config = { matcher: "/((?!_next/static/).*)" };
