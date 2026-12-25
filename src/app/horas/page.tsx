import type { Metadata } from "next";
import { connection } from "next/server";
import { AtualizarAoFocar } from "@/components/atualizar-ao-focar";
import { SemBanco } from "@/components/sem-banco";
import { carregarHoras, type HorasDaSemana } from "@/lib/horas/fonte";
import { ehDataValida, inicioDaSemana } from "@/lib/tarefas/datas";
import { carregarTarefas, type Fonte } from "@/lib/tarefas/fonte";
import { nomesDeProjetos, SEM_PROJETO } from "@/lib/tarefas/visao";
import { QuadroDeHoras } from "./quadro";

export const metadata: Metadata = { title: "Horas" };

export default async function PaginaHoras({ searchParams }: { searchParams: Promise<{ semana?: string | string[] }> }) {
  await connection();
  const { semana } = await searchParams;
  const fonte = await carregarTarefas();
  if (!fonte.ok) return <SemBanco fonte={fonte} />;

  // Qualquer dia serve de endereço; semana que ainda não chegou vira a de hoje.
  const atual = inicioDaSemana(fonte.hoje);
  const pedida = typeof semana === "string" && ehDataValida(semana) ? inicioDaSemana(semana) : atual;
  let horas: HorasDaSemana;
  try {
    horas = await carregarHoras(pedida > atual ? atual : pedida);
  } catch (erro) {
    console.error("[jarvis] não deu para ler as horas:", (erro as { code?: string }).code ?? "erro no banco");
    const semHoras: Extract<Fonte, { ok: false }> = { ok: false, motivo: "erro-banco", hoje: fonte.hoje, fuso: fonte.fuso };
    return <SemBanco fonte={semHoras} />;
  }

  const projetos = [...new Set([...horas.projetos, ...nomesDeProjetos(fonte.tarefas).filter((p) => p !== SEM_PROJETO)])];
  return (
    <>
      <AtualizarAoFocar />
      <QuadroDeHoras {...horas} projetos={projetos.sort((a, b) => a.localeCompare(b, "pt-BR"))} hoje={fonte.hoje} fuso={fonte.fuso} demo={fonte.modo === "demo"} />
    </>
  );
}
