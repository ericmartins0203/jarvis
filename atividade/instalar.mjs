// Põe e tira o hook de atividade no settings.json do Claude Code, sem mexer no resto.
// Uso: node atividade/instalar.mjs [--remover] [--simular]
import { constants, copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { ehObjeto } from "./comum.mjs";

const MARCA = "# jarvis-atividade";
const aspas = (texto) => `'${texto.replaceAll("'", `'\\''`)}'`;
const script = fileURLToPath(new URL("./registrar.mjs", import.meta.url));
// O fim do comando garante silêncio e saída 0 até se o Node ou esta pasta sumirem.
const command = `${aspas(process.execPath)} ${aspas(script)} >/dev/null 2>&1 || true ${MARCA}`;
const gancho = { type: "command", command, timeout: 5 };
const emSegundoPlano = { hooks: [{ ...gancho, async: true }] };
const DESEJADOS = {
  SessionStart: { hooks: [gancho] },
  UserPromptSubmit: emSegundoPlano,
  PostToolUse: { matcher: "Edit|Write|MultiEdit|NotebookEdit|Bash", ...emSegundoPlano },
  Stop: emSegundoPlano,
  SessionEnd: { hooks: [gancho] }, // o Claude Code está fechando: em segundo plano, poderia morrer antes
};

const ehNosso = (h) => typeof h?.command === "string" && h.command.endsWith(MARCA);
const temNosso = (grupo) => Array.isArray(grupo?.hooks) && grupo.hooks.some(ehNosso);

function falhar(mensagem) {
  console.error(`${mensagem}\nNada foi alterado.`);
  process.exit(1);
}

const opcoes = process.argv.slice(2);
const estranha = opcoes.find((o) => !["--remover", "--simular"].includes(o));
if (estranha) falhar(`Opção desconhecida: ${estranha}. Use --remover ou --simular.`);
const remover = opcoes.includes("--remover");
const simular = opcoes.includes("--simular");

let destino = resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json");
let texto = null;
try {
  destino = realpathSync(destino); // se for um link (dotfiles), altera o arquivo de verdade
  texto = readFileSync(destino, "utf8");
} catch (erro) {
  if (erro.code !== "ENOENT") falhar(`Não consegui ler ${destino}: ${erro.message}`);
  if (lstatSync(destino, { throwIfNoEntry: false })) falhar(`${destino} é um link para um arquivo que não existe.`);
}

let config = {};
try {
  if (texto !== null) config = JSON.parse(texto);
} catch {
  falhar(`${destino} não é um JSON válido. Corrija o arquivo e rode de novo.`);
}
if (!ehObjeto(config) || !ehObjeto(config.hooks ?? {})) falhar(`${destino} não tem o formato esperado.`);

const hooks = { ...config.hooks };
const mudancas = [];
for (const evento of new Set([...Object.keys(hooks), ...Object.keys(DESEJADOS)])) {
  const atuais = hooks[evento] ?? [];
  const desejado = remover ? undefined : DESEJADOS[evento];
  if (!Array.isArray(atuais)) {
    if (!DESEJADOS[evento]) continue;
    falhar(`Em ${destino}, "hooks.${evento}" não é uma lista.`);
  }
  const nossos = atuais.filter(temNosso);
  if (desejado ? nossos.length === 1 && isDeepStrictEqual(nossos[0], desejado) : nossos.length === 0) continue;

  const novos = atuais.flatMap((grupo) => {
    if (!temNosso(grupo)) return [grupo];
    const alheios = grupo.hooks.filter((h) => !ehNosso(h));
    return alheios.length ? [{ ...grupo, hooks: alheios }] : [];
  });
  if (desejado) novos.push(desejado);
  if (novos.length) hooks[evento] = novos;
  else delete hooks[evento];
  mudancas.push(`  ${!desejado ? "-" : nossos.length ? "~" : "+"} ${evento}`);
}

if (mudancas.length === 0) {
  console.log(remover ? "O hook não está instalado. Nada a fazer." : "O hook já está instalado. Nada a fazer.");
  process.exit(0);
}

const novo = { ...config, hooks };
if (Object.keys(hooks).length === 0) delete novo.hooks;

console.log(`${destino}\n${mudancas.join("\n")}`);
if (!remover) console.log(`Comando: ${command}`);
if (simular) {
  console.log("Simulação: nada foi gravado.");
  process.exit(0);
}

try {
  let mode = 0o600;
  if (texto === null) {
    mkdirSync(dirname(destino), { recursive: true });
  } else {
    mode = statSync(destino).mode & 0o777;
    const copia = `${destino}.jarvis-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`;
    copyFileSync(destino, copia, constants.COPYFILE_EXCL);
    console.log(`Cópia de segurança: ${copia}`);
  }
  // Grava ao lado e troca de uma vez, para nunca deixar o arquivo pela metade.
  const recuo = texto?.match(/^\{\r?\n([ \t]+)/)?.[1] ?? 2;
  const temporario = `${destino}.jarvis-${process.pid}.tmp`;
  writeFileSync(temporario, `${JSON.stringify(novo, null, recuo)}\n`, { mode });
  renameSync(temporario, destino);
} catch (erro) {
  falhar(`Não consegui gravar ${destino}: ${erro.message}`);
}
console.log(remover ? "Removido. Os registros já gravados continuam no lugar." : "Instalado. Vale para as próximas sessões.");
