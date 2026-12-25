// Mostra o tempo estimado por dia e projeto. Uso: npm run atividade:resumo -- [--dias 7]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { calcularTempos, DIA, FUSO, lerEventos, noFuso } from "./calculo.mjs";
import { arquivoConfig, lerConfig, pastaDados } from "./comum.mjs";

function lerDias() {
  try {
    const { values } = parseArgs({ options: { dias: { type: "string", default: "7" } } });
    if (/^[1-9]\d{0,3}$/.test(values.dias)) return Number(values.dias);
  } catch {
    // cai na mensagem abaixo
  }
  console.error("Uso: npm run atividade:resumo -- [--dias 7]");
  process.exit(1);
}

const dias = lerDias();
const hoje = Date.parse(noFuso(Date.now()).dia);
const diaISO = (ms) => new Date(ms).toISOString().slice(0, 10);
const primeiroDia = diaISO(hoje - (dias - 1) * DIA);
// Um dia a mais para trás: o intervalo que atravessa a meia-noite começa na véspera.
const primeiroMes = diaISO(hoje - dias * DIA).slice(0, 7);

let arquivos = [];
try {
  arquivos = readdirSync(pastaDados()).filter((n) => /^\d{4}-\d{2}\.jsonl$/.test(n) && n.slice(0, 7) >= primeiroMes);
} catch (erro) {
  if (erro.code !== "ENOENT") throw erro;
}

const lidos = arquivos.map((nome) => lerEventos(readFileSync(join(pastaDados(), nome), "utf8")));
const ilegiveis = lidos.reduce((soma, l) => soma + l.ilegiveis, 0);
const tempos = [...calcularTempos(lidos.flatMap((l) => l.eventos))]
  .filter(([dia]) => dia >= primeiroDia)
  .sort(([a], [b]) => a.localeCompare(b));

const formatar = (ms) => {
  const minutos = Math.round(ms / 60_000);
  return `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, "0")}`;
};

console.log(`Tempo estimado por projeto, de ${primeiroDia} a ${diaISO(hoje)} (${FUSO})\n`);
if (tempos.length === 0) console.log("Nenhuma atividade registrada no período.");
for (const [dia, doDia] of tempos) {
  console.log(dia);
  for (const [projeto, ms] of [...doDia].sort(([, a], [, b]) => b - a)) {
    console.log(`  ${formatar(ms).padStart(6)}  ${projeto}`);
  }
}
console.log("\nÉ uma estimativa: soma os intervalos entre eventos do projeto, com até 15 min em cada um e sem contar depois do fim da sessão.");
console.log("Projetos tocados ao mesmo tempo contam cada um o seu.");
if (ilegiveis) console.log(`Linhas ilegíveis, puladas: ${ilegiveis}.`);
try {
  lerConfig();
} catch (erro) {
  console.log(`Atenção: nada está sendo gravado, porque ${arquivoConfig()} tem erro (${erro.message}).`);
}
