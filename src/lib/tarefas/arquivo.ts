// O tarefas.md do vault, para o importador e para a demo. Só leitura.

import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { somarDias } from "./datas";
import { lerTarefas, type ArquivoDeTarefas } from "./parser";

export const DEMO = path.join(process.cwd(), "fixtures", "demo", "tarefas.md");

/** Caminho do tarefas.md a partir do SECOND_BRAIN_PATH (pasta do vault ou o próprio .md). */
export function caminhoDoArquivo(valor: string | undefined): string | undefined {
  const bruto = valor?.trim();
  if (!bruto) return undefined;
  const expandido = bruto === "~" || bruto.startsWith("~/")
    ? path.join(os.homedir(), bruto.slice(1))
    : bruto;
  const absoluto = path.resolve(expandido);
  return absoluto.endsWith(".md") ? absoluto : path.join(absoluto, "tarefas.md");
}

/** No demo, `{{hoje}}`, `{{hoje+3}}` e `{{hoje-2}}` viram datas reais, para a demo nunca envelhecer. */
export function resolverDatasDaDemo(md: string, hoje: string): string {
  return md.replace(/\{\{hoje([+-]\d+)?\}\}/g, (_, n?: string) => somarDias(hoje, n ? Number(n) : 0));
}

export async function lerArquivo(caminho: string): Promise<ArquivoDeTarefas> {
  return lerTarefas(await readFile(caminho, "utf8"));
}

export async function lerDemo(hoje: string): Promise<ArquivoDeTarefas> {
  return lerTarefas(resolverDatasDaDemo(await readFile(DEMO, "utf8"), hoje));
}
