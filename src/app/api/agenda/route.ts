import { motivoDaRecusa } from "@/lib/acesso";
import { carregarAgenda } from "@/lib/agenda/fonte";
import { MAX_DIAS } from "@/lib/agenda/tipos";
import { diasEntre, ehDataValida } from "@/lib/tarefas/datas";

export const dynamic = "force-dynamic";

const cabecalhos = { "Cache-Control": "no-store" };

/** Eventos e feriados de `de` até `ate` (AAAA-MM-DD, inclusivos). */
export async function GET(pedido: Request) {
  if (motivoDaRecusa(pedido.headers)) {
    return Response.json({ erro: "Acesso não permitido." }, { status: 403, headers: cabecalhos });
  }
  const q = new URL(pedido.url).searchParams;
  const de = q.get("de") ?? "";
  const ate = q.get("ate") ?? "";
  if (!ehDataValida(de) || !ehDataValida(ate) || ate < de || diasEntre(de, ate) >= MAX_DIAS) {
    return Response.json({ erro: `Use de e ate como AAAA-MM-DD, até ${MAX_DIAS} dias.` }, { status: 400, headers: cabecalhos });
  }
  return Response.json(await carregarAgenda({ de, ate }), { headers: cabecalhos });
}
