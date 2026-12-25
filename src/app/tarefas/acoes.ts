"use server";

// O que a tela pode mudar. Cada ação valida de novo no servidor (o navegador
// não é confiável), grava pelo repositório e pede ao Next para reler a página.

import { refresh } from "next/cache";
import { ehDataValida, ehHoraValida } from "@/lib/tarefas/datas";
import { hoje, repositorio } from "@/lib/tarefas/fonte";
import { validar, type Erros } from "@/lib/tarefas/regras";
import { TarefaMudou, TarefaNaoEncontrada } from "@/lib/tarefas/repositorio";

export type Resposta = { ok: true; id?: string; versao?: string } | { ok: false; erros?: Erros; mensagem?: string };

const CAMPOS = ["texto", "prazo", "hora", "est", "prio", "projeto", "status"] as const;

function texto(fd: FormData, campo: string): string | undefined {
  const v = fd.get(campo);
  return typeof v === "string" ? v : undefined;
}

const MUDOU_NO_EDITOR =
  "Esta tarefa mudou enquanto o editor estava aberto, e nada foi gravado nem apagado. Copie o que precisar, feche e abra de novo para ver como ela está.";
const MUDOU_AO_MOVER = "Esta tarefa mudou antes de você movê-la, e nada foi gravado. A tela foi atualizada: confira e tente de novo.";

function falha(erro: unknown, seMudou = MUDOU_NO_EDITOR): Resposta {
  if (erro instanceof TarefaNaoEncontrada) {
    refresh();
    return { ok: false, mensagem: "Essa tarefa não existe mais. A lista foi atualizada." };
  }
  if (erro instanceof TarefaMudou) {
    refresh();
    return { ok: false, mensagem: seMudou };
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

function versaoValida(versao: unknown): versao is string | undefined {
  return versao === undefined || typeof versao === "string";
}

/** Muda só o dia e o horário (arrastar no calendário). Sem `hora`, fica a que está gravada; null tira. */
export async function moverTarefa(id: string, prazo: string | null, hora?: string | null, versao?: string): Promise<Resposta> {
  if (typeof id !== "string" || !versaoValida(versao)) return { ok: false, mensagem: "Pedido inválido." };
  if (prazo !== null && (typeof prazo !== "string" || !ehDataValida(prazo))) return { ok: false, mensagem: "Data inválida." };
  if (hora !== undefined && hora !== null && (typeof hora !== "string" || !ehHoraValida(hora) || prazo === null)) {
    return { ok: false, mensagem: "Horário inválido." };
  }
  try {
    const repo = await repositorio();
    const t = await repo.mover(id, prazo ?? undefined, hora, hoje(), versao);
    refresh();
    return { ok: true, id: t.id, versao: t.versao };
  } catch (erro) {
    return falha(erro, MUDOU_AO_MOVER);
  }
}

export async function apagarTarefa(id: string, versao?: string): Promise<Resposta> {
  if (typeof id !== "string" || !versaoValida(versao)) return { ok: false, mensagem: "Pedido inválido." };
  try {
    await (await repositorio()).apagar(id, versao);
    refresh();
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}
