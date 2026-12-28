// Falhas conhecidas, altas ou críticas, nas dependências. Uso: npm run auditar
//
// Reprova só o que chega à imagem do app, que leva apenas as `dependencies`. O resto (a imagem
// de migração e o que só serve para desenvolver) aparece com o motivo de não ser urgente.

import { spawnSync } from "node:child_process";

/** Conferidas uma a uma. Sai daqui quando a dependência for corrigida. */
const FORA_DO_APP = {
  "GHSA-7589-6fvf-x4pw": { pacote: "effect", motivo: "Vem com o comando do Prisma, na imagem de migração. Só lê o nosso prisma.config.ts: ninguém de fora manda texto para ele." },
  "GHSA-f763-mv98-7rv9": { pacote: "mysql2", motivo: "Vem com o comando do Prisma, na imagem de migração. O JARVIS usa Postgres: o driver do MySQL nunca é aberto." },
};

/** As falhas altas e críticas, pelo código (GHSA). O npm sai com erro quando acha alguma: o que vale é o JSON. */
function auditar(...args) {
  const { stdout } = spawnSync("npm", ["audit", "--json", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  let relatorio;
  try {
    relatorio = JSON.parse(stdout);
  } catch {
    // Cai na conferência abaixo.
  }
  if (!relatorio?.vulnerabilities) {
    console.error("Não consegui consultar as falhas no npm. Isso não quer dizer que não há: rode de novo.");
    process.exit(2);
  }
  const avisos = Object.values(relatorio.vulnerabilities).flatMap((v) => v.via.filter((x) => typeof x === "object"));
  return new Map(avisos.filter((a) => ["high", "critical"].includes(a.severity)).map((a) => [a.url.split("/").pop(), a]));
}

if (process.argv.includes("--fora-do-app")) {
  // Para o CI conferir, na imagem, que estes pacotes não estão lá.
  console.log(Object.values(FORA_DO_APP).map((f) => f.pacote).join("\n"));
  process.exit();
}

const noApp = auditar("--omit=dev", "--omit=optional", "--omit=peer");
const todas = auditar();
const linha = (codigo, a) => `${a.name}: ${a.title} (${codigo}, ${a.severity})`;

for (const [codigo, a] of noApp) console.log(`REPROVA  ${linha(codigo, a)}\n         ${a.url}`);
for (const [codigo, a] of todas) {
  if (noApp.has(codigo)) continue;
  const conhecida = FORA_DO_APP[codigo];
  console.log(`${conhecida ? "fora do app" : "NOVA, fora do app"}  ${linha(codigo, a)}\n         ${conhecida?.motivo ?? "Confira e anote o motivo em scripts/auditar.mjs."}`);
  if (!conhecida && process.env.GITHUB_ACTIONS) console.log(`::warning title=Falha nova fora do app::${linha(codigo, a)}`);
}
for (const codigo of Object.keys(FORA_DO_APP)) {
  if (!todas.has(codigo)) console.log(`Já corrigida: tire ${codigo} (${FORA_DO_APP[codigo].pacote}) de scripts/auditar.mjs.`);
}
console.log(noApp.size ? `\n${noApp.size} no app. Atualize antes de publicar.` : "\nNenhuma falha alta ou crítica chega ao app.");
process.exitCode = noApp.size ? 1 : 0;
