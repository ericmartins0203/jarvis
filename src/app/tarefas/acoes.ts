"use server";

// O que a tela pode mudar. Cada ação valida de novo no servidor (o navegador
// não é confiável), grava pelo repositório e pede ao Next para reler a página.

import { refresh } from "next/cache";
import { ehDataValida, ehHoraValida } from "@/lib/tarefas/datas";
import { hoje, repositorio } from "@/lib/tarefas/fonte";
import { validar, type Erros } from "@/lib/tarefas/regras";
import { TarefaMudou, TarefaNaoEncontrada } from "@/lib/tarefas/repositorio";

export type Resposta = { ok: true; id?: string } | { ok: false; erros?: Erros; mensagem?: string };

const CAMPOS = ["texto", "prazo", "hora", "est", "prio", "projeto", "status"] as const;

function texto(fd: FormData, campo: string): string | undefined {
  const v = fd.get(campo);
  return typeof v === "string" ? v : undefined;
}

function falha(erro: unknown): Resposta {
  if (erro instanceof TarefaNaoEncontrada) {
    refresh();
    return { ok: false, mensagem: "Essa tarefa não existe mais. A lista foi atualizada." };
  }
  if (erro instanceof TarefaMudou) {
    refresh();
    return {
      ok: false,
      mensagem: "Esta tarefa mudou enquanto você editava, e nada foi gravado. Copie o que precisar, feche e abra de novo para ver como ela está.",
    };
  }
  console.error("[jarvis] falha ao gravar:", erro);
  return { ok: false, mensagem: "Não deu para gravar. Confira se o banco está no ar e tente de novo." };
}

/** Cria (sem `id`) ou edita (com `id`) a partir do formulário. */
export async function salvarTarefa(_anterior: Resposta | null, fd: FormData): Promise<Resposta> {
  const entrada = Object.fromEntries(CAMPOS.map((c) => [c, texto(fd, c)]));
  const v = validar(entrada);
  if (!v.ok) return { ok: false, erros: v.erros };

  const id = texto(fd, "id")?.trim();
  const versao = texto(fd, "versao") || undefined;
  try {
    const repo = await repositorio();
    const t = id ? await repo.editar(id, v.dados, hoje(), versao) : await repo.criar(v.dados, hoje());
    refresh();
    return { ok: true, id: t.id };
  } catch (erro) {
    return falha(erro);
  }
}

export async function marcarConcluida(id: string, concluida: boolean): Promise<Resposta> {
  if (typeof id !== "string" || typeof concluida !== "boolean") return { ok: false, mensagem: "Pedido inválido." };
  try {
    const repo = await repositorio();
    const t = concluida ? await repo.concluir(id, hoje()) : await repo.reabrir(id, hoje());
    refresh();
    return { ok: true, id: t.id };
  } catch (erro) {
    return falha(erro);
  }
}

/** Muda só o dia e o horário (atalhos e, no calendário, arrastar). */
export async function moverTarefa(id: string, prazo: string | null, hora: string | null): Promise<Resposta> {
  if (typeof id !== "string") return { ok: false, mensagem: "Pedido inválido." };
  if (prazo !== null && (typeof prazo !== "string" || !ehDataValida(prazo))) return { ok: false, mensagem: "Data inválida." };
  if (hora !== null && (typeof hora !== "string" || !ehHoraValida(hora) || prazo === null)) {
    return { ok: false, mensagem: "Horário inválido." };
  }
  try {
    const repo = await repositorio();
    const t = await repo.mover(id, prazo ?? undefined, hora ?? undefined, hoje());
    refresh();
    return { ok: true, id: t.id };
  } catch (erro) {
    return falha(erro);
  }
}

export async function apagarTarefa(id: string): Promise<Resposta> {
  if (typeof id !== "string") return { ok: false, mensagem: "Pedido inválido." };
  try {
    await (await repositorio()).apagar(id);
    refresh();
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}
