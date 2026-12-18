import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { caminhoDoArquivo, resolverDatasDaDemo } from "./arquivo";
import { lerTarefas } from "./parser";

describe("caminhoDoArquivo", () => {
  it("aponta para tarefas.md dentro da pasta do vault", () => {
    expect(caminhoDoArquivo("/vault")).toBe(path.join("/vault", "tarefas.md"));
  });

  it("expande ~ para a home", () => {
    expect(caminhoDoArquivo("~/code/vault")).toBe(path.join(os.homedir(), "code/vault/tarefas.md"));
  });

  it("aceita o caminho do próprio .md", () => {
    expect(caminhoDoArquivo("/outro/lugar/minhas-tarefas.md")).toBe("/outro/lugar/minhas-tarefas.md");
  });

  it("vazio é não configurado", () => {
    expect(caminhoDoArquivo(undefined)).toBeUndefined();
    expect(caminhoDoArquivo("  ")).toBeUndefined();
  });
});

describe("demo", () => {
  const bruto = readFileSync(path.join(__dirname, "../../../fixtures/demo/tarefas.md"), "utf8");
  const md = resolverDatasDaDemo(bruto, "2026-12-31");

  it("troca as datas relativas por datas reais", () => {
    expect(resolverDatasDaDemo("[prazo:: {{hoje+2}}] [feito:: {{hoje-1}}] {{hoje}}", "2026-12-31")).toBe(
      "[prazo:: 2027-01-02] [feito:: 2026-12-30] 2026-12-31",
    );
    expect(md).not.toMatch(/(::|atualizado:)\s*\{\{/);
  });

  it("tem só linhas dentro do formato", () => {
    const { tarefas, atualizado } = lerTarefas(md);
    expect(atualizado).toBe("2026-12-30");
    expect(tarefas.length).toBeGreaterThan(10);
    expect(tarefas.flatMap((t) => t.avisos)).toEqual([]);
  });
});
