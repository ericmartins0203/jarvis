import type { Viewport } from "next";
import { connection } from "next/server";
import { AtualizarAoFocar } from "@/components/atualizar-ao-focar";
import { SemBanco } from "@/components/sem-banco";
import { carregarTarefas } from "@/lib/tarefas/fonte";
import { PainelDoDia } from "./inicio/painel";

export const viewport: Viewport = { themeColor: "#050e14" };

export default async function PaginaInicial() {
  await connection();
  const fonte = await carregarTarefas();
  if (!fonte.ok) return <SemBanco fonte={fonte} />;
  return (
    <>
      <AtualizarAoFocar />
      <PainelDoDia tarefas={fonte.tarefas} hoje={fonte.hoje} fuso={fonte.fuso} lidoEm={new Date().toISOString()} demo={fonte.modo === "demo"} />
    </>
  );
}
