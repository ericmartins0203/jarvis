import { carregarTarefas } from "@/lib/tarefas/fonte";

// GET /api/saude — para o healthcheck do container. É a única rota que responde
// sem identidade (src/proxy.ts), por isso não diz nada além de "está de pé".
// Lê as tarefas de verdade: um app novo que não entende o banco não está saudável.
export const dynamic = "force-dynamic";

export async function GET() {
  const fonte = await carregarTarefas();
  const banco = !fonte.ok ? "fora" : fonte.modo === "demo" ? "demo" : "ok";
  return Response.json({ app: "ok", banco }, { status: fonte.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
