import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarTarefas, type Fonte } from "@/lib/tarefas/fonte";
import { AtualizarAoFocar } from "@/components/atualizar-ao-focar";
import { Quadro } from "./quadro";

export const metadata: Metadata = { title: "Tarefas" };

export default async function PaginaTarefas() {
  // Lê o banco a cada visita: outra aba ou outro aparelho pode ter mudado algo.
  await connection();
  const fonte = await carregarTarefas();

  if (!fonte.ok) return <SemBanco fonte={fonte} />;

  return (
    <>
      <AtualizarAoFocar />
      <Suspense>
        <Quadro tarefas={fonte.tarefas} hoje={fonte.hoje} fuso={fonte.fuso} demo={fonte.modo === "demo"} />
      </Suspense>
    </>
  );
}

function SemBanco({ fonte }: { fonte: Extract<Fonte, { ok: false }> }) {
  return (
    <main className="mx-auto max-w-[42rem] px-5 py-16">
      <p className="text-sm font-semibold">JARVIS</p>
      <h1 className="mt-6 text-[2.25rem] leading-tight font-extrabold tracking-[-0.02em]">
        {fonte.motivo === "sem-banco" ? "Diga onde está o banco" : "Não deu para falar com o banco"}
      </h1>

      {fonte.motivo === "sem-banco" ? (
        <div className="mt-6 space-y-4 text-[1.0625rem] leading-relaxed">
          <p>
            As tarefas ficam no Postgres do JARVIS. Coloque a <code>DATABASE_URL</code> no <code>.env</code>{" "}
            na raiz deste projeto e reinicie o servidor:
          </p>
          <pre className="overflow-x-auto rounded-md bg-superficie p-4 text-sm">
            DATABASE_URL=postgresql://jarvis:SENHA@127.0.0.1:5432/jarvis
          </pre>
          <p>
            Para ver o app com tarefas fictícias, sem banco, rode <code>npm run demo</code>.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4 text-[1.0625rem] leading-relaxed">
          {fonte.detalhe && (
            <p>
              Recebi: <code className="break-all">{fonte.detalhe}</code>
            </p>
          )}
          <p>Confira se o banco está no ar e se a migração rodou:</p>
          <pre className="overflow-x-auto rounded-md bg-superficie p-4 text-sm">
            {"docker compose up -d db\nnpx prisma migrate deploy"}
          </pre>
          <p>O passo a passo está em <code>docs/local.md</code>.</p>
        </div>
      )}
    </main>
  );
}
