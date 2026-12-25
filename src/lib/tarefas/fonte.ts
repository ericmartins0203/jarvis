import "server-only";

import { banco, bancoConfigurado } from "@/lib/banco";
import { lerDemo } from "./arquivo";
import { FUSO_PADRAO, hojeNoFuso } from "./datas";
import type { Repositorio } from "./repositorio";
import { RepositorioNoBanco } from "./repositorio-banco";
import { RepositorioEmMemoria } from "./repositorio-memoria";
import type { Tarefa } from "./tipos";

// De onde a tela lê e onde grava: o Postgres (DATABASE_URL) ou, no modo
// demo, tarefas fictícias na memória do servidor.

export type Modo = "banco" | "demo";

export type Fonte =
  | { ok: true; modo: Modo; tarefas: Tarefa[]; hoje: string; fuso: string }
  | { ok: false; motivo: "sem-banco" | "erro-banco"; detalhe?: string; hoje: string; fuso: string };

export function fusoConfigurado(): string {
  const fuso = process.env.JARVIS_TZ?.trim() || FUSO_PADRAO;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso });
    return fuso;
  } catch {
    console.warn(`[jarvis] JARVIS_TZ="${fuso}" não é um fuso válido; usando ${FUSO_PADRAO}.`);
    return FUSO_PADRAO;
  }
}

export function hoje(): string {
  return hojeNoFuso(fusoConfigurado());
}

export function modoDemo(): boolean {
  return ["1", "true", "sim"].includes((process.env.JARVIS_DEMO ?? "").trim().toLowerCase());
}

const global = globalThis as { jarvisDemo?: Promise<RepositorioEmMemoria> };

/** A demo começa com as tarefas de fixtures/demo e guarda as mudanças até o servidor reiniciar. */
function repositorioDaDemo(): Promise<RepositorioEmMemoria> {
  global.jarvisDemo ??= lerDemo(hoje()).then(
    ({ tarefas }) => new RepositorioEmMemoria(tarefas.map(({ linha, ...t }) => ({ ...t, id: `demo-${linha}` }))),
  );
  return global.jarvisDemo;
}

export async function repositorio(): Promise<Repositorio> {
  if (modoDemo()) return repositorioDaDemo();
  return new RepositorioNoBanco(banco());
}

export async function carregarTarefas(): Promise<Fonte> {
  const fuso = fusoConfigurado();
  const dia = hojeNoFuso(fuso);
  const demo = modoDemo();
  if (!demo && !bancoConfigurado()) return { ok: false, motivo: "sem-banco", hoje: dia, fuso };
  try {
    const repo = await repositorio();
    return { ok: true, modo: demo ? "demo" : "banco", tarefas: await repo.listar(dia), hoje: dia, fuso };
  } catch (erro) {
    console.error("[jarvis] não deu para ler as tarefas:", erro);
    return { ok: false, motivo: "erro-banco", detalhe: resumoDoErro(erro), hoje: dia, fuso };
  }
}

/** Uma linha que ajude a achar o problema, sem a URL do banco (que leva a senha). */
function resumoDoErro(erro: unknown): string {
  const e = erro as { code?: string; message?: string; cause?: { code?: string } };
  const codigo = e.cause?.code ?? e.code;
  const msg = (e.message ?? String(erro)).split("\n").find((l) => l.trim()) ?? "";
  return [codigo, msg.replace(/postgres(ql)?:\/\/\S+/g, "postgresql://…")].filter(Boolean).join(": ").slice(0, 240);
}
