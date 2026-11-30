import "server-only";

import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { FUSO_PADRAO, hojeNoFuso, somarDias } from "./datas";
import { lerTarefas, type ArquivoDeTarefas } from "./parser";

// De onde vêm as tarefas: o tarefas.md do clone local do second brain
// (SECOND_BRAIN_PATH) ou, no modo demo, um arquivo fictício deste repo.
// O app só lê. Quem escreve no tarefas.md continua sendo a skill `tarefas`.

const DEMO = path.join(process.cwd(), "fixtures", "demo", "tarefas.md");

export type Fonte =
  | {
      ok: true;
      modo: "vault" | "demo";
      caminho: string;
      arquivo: ArquivoDeTarefas;
      /** Última modificação do arquivo no disco, em ISO. */
      modificadoEm: string;
      hoje: string;
      fuso: string;
    }
  | {
      ok: false;
      motivo: "sem-caminho" | "nao-encontrado" | "erro-leitura";
      caminho?: string;
      detalhe?: string;
      hoje: string;
      fuso: string;
    };

function fusoConfigurado(): string {
  const fuso = process.env.JARVIS_TZ?.trim() || FUSO_PADRAO;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso });
    return fuso;
  } catch {
    console.warn(`[jarvis] JARVIS_TZ="${fuso}" não é um fuso válido; usando ${FUSO_PADRAO}.`);
    return FUSO_PADRAO;
  }
}

export function modoDemo(): boolean {
  return ["1", "true", "sim"].includes((process.env.JARVIS_DEMO ?? "").trim().toLowerCase());
}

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

export async function carregarTarefas(): Promise<Fonte> {
  const fuso = fusoConfigurado();
  const hoje = hojeNoFuso(fuso);
  const demo = modoDemo();
  const caminho = demo ? DEMO : caminhoDoArquivo(process.env.SECOND_BRAIN_PATH);

  if (!caminho) return { ok: false, motivo: "sem-caminho", hoje, fuso };

  try {
    const [conteudo, info] = await Promise.all([readFile(caminho, "utf8"), stat(caminho)]);
    return {
      ok: true,
      modo: demo ? "demo" : "vault",
      caminho,
      arquivo: lerTarefas(demo ? resolverDatasDaDemo(conteudo, hoje) : conteudo),
      modificadoEm: info.mtime.toISOString(),
      hoje,
      fuso,
    };
  } catch (erro) {
    const codigo = (erro as NodeJS.ErrnoException).code;
    return {
      ok: false,
      motivo: codigo === "ENOENT" ? "nao-encontrado" : "erro-leitura",
      caminho,
      detalhe: codigo ?? (erro as Error).message,
      hoje,
      fuso,
    };
  }
}
