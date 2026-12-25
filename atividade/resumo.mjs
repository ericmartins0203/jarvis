// Mostra o tempo estimado por dia e projeto. Uso: npm run atividade:resumo -- [--dias 7]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { arquivoConfig, lerConfig, pastaDados } from "./comum.mjs";

const TETO = 15 * 60_000;
const DIA = 24 * 60 * 60_000;
const FUSO = "America/Sao_Paulo";
const relogio = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, dateStyle: "short", timeStyle: "medium" });

/** O dia em São Paulo e quanto falta para a meia-noite de lá. */
function noFuso(instante) {
  const [dia, hora] = relogio.format(instante).split(" ");
  const [h, m, s] = hora.split(":").map(Number);
  return { dia, ateMeiaNoite: DIA - ((h * 60 + m) * 60 + s) * 1000 - (instante % 1000) };
}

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

const instantes = new Map(); // projeto -> instantes de todas as sessões, juntos
let ilegiveis = 0;
for (const nome of arquivos) {
  for (const texto of readFileSync(join(pastaDados(), nome), "utf8").split("\n")) {
    if (!texto) continue;
    try {
      const { em, projeto } = JSON.parse(texto);
      const instante = Date.parse(em);
      if (Number.isNaN(instante) || typeof projeto !== "string") throw new Error("linha incompleta");
      if (!instantes.has(projeto)) instantes.set(projeto, []);
      instantes.get(projeto).push(instante);
    } catch {
      ilegiveis++;
    }
  }
}

const tempos = new Map(); // dia -> projeto -> ms
function somar(dia, projeto, ms) {
  if (dia < primeiroDia) return;
  if (!tempos.has(dia)) tempos.set(dia, new Map());
  const doDia = tempos.get(dia);
  doDia.set(projeto, (doDia.get(projeto) ?? 0) + ms);
}
for (const [projeto, lista] of instantes) {
  lista.sort((a, b) => a - b);
  lista.forEach((inicio, i) => {
    const duracao = Math.min((lista[i + 1] ?? inicio) - inicio, TETO);
    const { dia, ateMeiaNoite } = noFuso(inicio);
    somar(dia, projeto, Math.min(duracao, ateMeiaNoite));
    if (duracao > ateMeiaNoite) somar(noFuso(inicio + duracao).dia, projeto, duracao - ateMeiaNoite);
  });
}

const formatar = (ms) => {
  const minutos = Math.round(ms / 60_000);
  return `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, "0")}`;
};

console.log(`Tempo estimado por projeto, de ${primeiroDia} a ${diaISO(hoje)} (${FUSO})\n`);
if (tempos.size === 0) console.log("Nenhuma atividade registrada no período.");
for (const [dia, projetos] of [...tempos].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(dia);
  for (const [projeto, ms] of [...projetos].sort(([, a], [, b]) => b - a)) {
    console.log(`  ${formatar(ms).padStart(6)}  ${projeto}`);
  }
}
console.log("\nÉ uma estimativa: soma os intervalos entre eventos do projeto, com até 15 min em cada um.");
console.log("Projetos tocados ao mesmo tempo contam cada um o seu.");
if (ilegiveis) console.log(`Linhas ilegíveis, puladas: ${ilegiveis}.`);
try {
  lerConfig();
} catch (erro) {
  console.log(`Atenção: nada está sendo gravado, porque ${arquivoConfig()} tem erro (${erro.message}).`);
}
