import { carregarTarefas } from "@/lib/tarefas/fonte";
import { agruparPorPrazo, resumir } from "@/lib/tarefas/visao";

// GET /api/tarefas — as mesmas tarefas da tela, em JSON, para a tela saber se
// o servidor responde, para o `npm run conferir` e para testes. Só leitura.
export const dynamic = "force-dynamic";

export async function GET() {
  const fonte = await carregarTarefas();
  if (!fonte.ok) {
    return Response.json(
      { erro: fonte.motivo, detalhe: fonte.detalhe ?? null },
      { status: fonte.motivo === "sem-banco" ? 500 : 503 },
    );
  }
  const { tarefas } = fonte;
  return Response.json(
    {
      hoje: fonte.hoje,
      fuso: fonte.fuso,
      modo: fonte.modo,
      resumo: resumir(tarefas, fonte.hoje),
      grupos: agruparPorPrazo(tarefas, fonte.hoje).map((g) => ({
        id: g.id,
        titulo: g.titulo,
        estMin: g.estMin,
        ids: g.itens.map((t) => t.id),
      })),
      tarefas,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
