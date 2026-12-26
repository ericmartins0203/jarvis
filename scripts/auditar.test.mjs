import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";

const script = fileURLToPath(new URL("./auditar.mjs", import.meta.url));
let bin;
beforeEach(() => (bin = mkdtempSync(join(tmpdir(), "auditar-"))));
afterEach(() => rmSync(bin, { recursive: true, force: true }));

const aviso = (codigo, name, severity = "high") => ({ name, severity, title: `Falha fictícia em ${name}`, url: `https://github.com/advisories/${codigo}` });
const relatorio = (...avisos) => ({ vulnerabilities: Object.fromEntries(avisos.map((a) => [a.name, { via: [a, "um-pacote-que-o-puxa"] }])) });

/** Um npm de mentira: com --omit responde pelo app; sem, por tudo. Sai com erro quando acha algo, como o de verdade. */
function auditar({ app, tudo }, env = {}) {
  writeFileSync(join(bin, "npm"), `#!${process.execPath}\nconst r = process.argv.includes("--omit=dev") ? ${JSON.stringify(app)} : ${JSON.stringify(tudo)};\nconsole.log(typeof r === "string" ? r : JSON.stringify(r));\nprocess.exitCode = 1;\n`);
  chmodSync(join(bin, "npm"), 0o755);
  const r = spawnSync(process.execPath, [script], { encoding: "utf8", env: { PATH: bin, ...env } });
  return { codigo: r.status, saida: r.stdout + r.stderr };
}

it("CA-06: falha alta ou crítica que chega ao app reprova; moderada, não", () => {
  for (const severity of ["high", "critical"]) {
    const a = aviso("GHSA-aaaa-bbbb-cccc", "pacote-do-app", severity);
    const r = auditar({ app: relatorio(a), tudo: relatorio(a) });
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain("REPROVA  pacote-do-app");
  }
  const leve = aviso("GHSA-aaaa-bbbb-cccc", "pacote-do-app", "moderate");
  expect(auditar({ app: relatorio(leve), tudo: relatorio(leve) }).codigo).toBe(0);
});

it("CA-06: a que só existe fora do app não reprova e sai com o motivo; nova, pede um", () => {
  const conhecida = aviso("GHSA-f763-mv98-7rv9", "mysql2");
  const r = auditar({ app: relatorio(), tudo: relatorio(conhecida, aviso("GHSA-nova-nova-nova", "ferramenta")) }, { GITHUB_ACTIONS: "true" });
  expect(r.codigo).toBe(0);
  expect(r.saida).toMatch(/fora do app {2}mysql2.*\n.*Postgres/);
  expect(r.saida).toMatch(/NOVA, fora do app {2}ferramenta/);
  expect(r.saida).toContain("::warning");
  expect(r.saida).toContain("Já corrigida: tire GHSA-7589-6fvf-x4pw (effect)");
});

it("CA-06: sem resposta do npm, não passa como se estivesse tudo bem", () => {
  for (const app of ["", "<html>", { error: { code: "ENETUNREACH" } }]) {
    const r = auditar({ app, tudo: relatorio() });
    expect(r.codigo).toBe(2);
    expect(r.saida).toContain("Não consegui consultar");
  }
});
