import { carregarTarefas } from "@/lib/tarefas/fonte";
import { agruparPorPrazo, resumir } from "@/lib/tarefas/visao";

// GET /api/tarefas — as mesmas tarefas da tela, em JSON, para a home,
// para o agente e para testes. Só leitura.
export const dynamic = "force-dynamic";

export async function GET() {
  const fonte = await carregarTarefas();
  if (!fonte.ok) {
    return Response.json(
      { erro: fonte.motivo, detalhe: fonte.detalhe ?? null },
      { status: fonte.motivo === "erro-leitura" ? 500 : 404 },
    );
  }
  const { tarefas, atualizado } = fonte.arquivo;
  return Response.json(
    {
      hoje: fonte.hoje,
      fuso: fonte.fuso,
      modo: fonte.modo,
      atualizado: atualizado ?? null,
      modificadoEm: fonte.modificadoEm,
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
