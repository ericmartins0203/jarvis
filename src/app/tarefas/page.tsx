import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarTarefas } from "@/lib/tarefas/fonte";
import { AtualizarAoFocar } from "@/components/atualizar-ao-focar";
import { SemBanco } from "@/components/sem-banco";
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
