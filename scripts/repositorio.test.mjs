import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Regras do repositório que ninguém lembra de conferir à mão.

const arquivos = execFileSync("git", ["ls-files"], { encoding: "utf8" }).trim().split("\n");
const linhas = (filtro) => arquivos.filter(filtro).flatMap((a) => readFileSync(a, "utf8").split("\n").map((texto, i) => ({ onde: `${a}:${i + 1}`, texto })));

it("CA-04: toda action está fixada por SHA, com a versão em comentário", () => {
  const usos = linhas((a) => a.startsWith(".github/workflows/")).filter((l) => /^\s*(- )?uses:/.test(l.texto));
  expect(usos.length).toBeGreaterThan(0);
  expect(usos.filter((l) => !/uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(\.\d+)*$/.test(l.texto))).toEqual([]);
});

it("CA-07: nenhum guia ou comentário cita as etapas do plano antigo", () => {
  // As passagens e os specs contam a história; o resto descreve o que existe.
  const atuais = linhas((a) => /\.(md|ya?ml|prisma|tsx?|mjs|sh|sql)$|Dockerfile|\.env\.example/.test(a) && !/^(docs\/passagens|specs)\//.test(a) && !a.endsWith("repositorio.test.mjs"));
  expect(atuais.filter((l) => /\bEtapa \d/.test(l.texto))).toEqual([]);
});
