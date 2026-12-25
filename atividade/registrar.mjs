// Hook do Claude Code: acrescenta uma linha por evento ao registro local de atividade.
// Nunca atrapalha a sessão: não escreve na tela e sempre sai com 0. Veja docs/atividade.md.
import { chmodSync, closeSync, fchmodSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { lerConfig, pastaDados } from "./comum.mjs";

const EVENTOS = ["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop", "SessionEnd"];
const EDICOES = ["Edit", "Write", "MultiEdit", "NotebookEdit"];
const GIT_COMMIT = /\bgit\s(?:[^\n;|&]*\s)?commit(?=\s|$)/;
const LIMITE_PEDIDO = 140;

// Na dúvida, esconde: um falso positivo só custa o texto daquele pedido.
const SEGREDOS = [
  /senha|passw|passphrase|pwd|secret|segredo|token|chave|credencia|credential|bearer|authorization|api.?key/i,
  /(?<![a-z])(?:pass|key)(?![a-z])/i,
  /\.env\b/i,
  /\b[A-Z][A-Z0-9_]{2,}\s*=\s*\S/, // VARIAVEL=valor
  /:\/\/[^\s]*@/, // URL com credencial
  /\beyJ[\w-]+\./, // JWT
  /-----BEGIN/,
  /\b(?:sk|pk|rk|gh[opsur]|github_pat|glpat|xox[a-z]|npm|hf|whsec|GOCSPX)[-_][\w-]{8,}/,
  /\b(?:AKIA|ASIA|AIza|ya29\.)[\w-]{8,}/,
  /\b\d{6,}:[\w-]{20,}/, // robô do Telegram
  /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/i, // UUID
  /(?=[A-Za-z_]*\d)[A-Za-z0-9_]{20,}/, // sequência longa com letras e números
];

function resumirPedido(texto) {
  const linha = texto.trimStart().split(/[\r\n]/, 1)[0].slice(0, 4000).trim();
  if (SEGREDOS.some((padrao) => padrao.test(linha))) return "[oculto]";
  return Array.from(linha).slice(0, LIMITE_PEDIDO).join("");
}

const ler = (arquivo) => {
  try {
    return readFileSync(arquivo, "utf8").trim();
  } catch {
    return null;
  }
};

/** Sobe as pastas até achar o git. Lê os arquivos direto, porque chamar o git custaria outro processo. */
function acharGit(pasta) {
  for (let raiz = resolve(pasta); ; raiz = dirname(raiz)) {
    // Em worktree e submódulo, `.git` é um arquivo que aponta para a pasta de verdade.
    const ponteiro = ler(join(raiz, ".git"))?.match(/^gitdir: (.+)$/m)?.[1];
    const git = resolve(raiz, ponteiro ?? ".git");
    const head = ler(join(git, "HEAD"));
    if (head) {
      const comum = ler(join(git, "commondir")); // só existe em worktree
      const principal = comum ? resolve(git, comum) : join(raiz, ".git");
      const nome = basename(principal).startsWith(".")
        ? basename(dirname(principal))
        : basename(principal, ".git"); // repo bare
      return { raiz, nome, ramo: head.match(/^ref: refs\/heads\/(.+)$/)?.[1] };
    }
    if (raiz === dirname(raiz)) return null;
  }
}

/** Relativo ao repo do próprio arquivo, que pode ser outra worktree. De outro projeto, não devolve nada. */
function caminhoRelativo(arquivo, cwd, git) {
  if (typeof arquivo !== "string" || !isAbsolute(arquivo)) return undefined;
  const dono = acharGit(dirname(arquivo));
  if (dono?.nome !== git?.nome) return undefined;
  const caminho = relative(dono?.raiz ?? cwd, arquivo);
  return caminho.startsWith("..") ? undefined : caminho;
}

function montarLinha(entrada, em) {
  const { hook_event_name: evento, session_id: sessao, tool_name: ferramenta, tool_input: dados } = entrada;
  if (!EVENTOS.includes(evento) || typeof sessao !== "string") return null;

  const commit = evento === "PostToolUse" && ferramenta === "Bash" && GIT_COMMIT.test(dados?.command);
  const edicao = evento === "PostToolUse" && EDICOES.includes(ferramenta);
  if (evento === "PostToolUse" && !commit && !edicao) return null;

  const cwd = typeof entrada.cwd === "string" ? entrada.cwd : process.cwd();
  const git = acharGit(cwd);
  const pasta = (git?.nome ?? basename(resolve(cwd))).replace(/\p{Cc}/gu, "") || "/";
  const config = lerConfig();
  const projeto = Object.hasOwn(config.apelidos, pasta) ? config.apelidos[pasta] : pasta;
  const esta = (lista) => lista.includes(pasta) || lista.includes(projeto);
  if (esta(config.ignorar)) return null;

  const linha = { v: 1, em, evento, sessao, projeto, ramo: git?.ramo };
  if (commit) {
    // O git responde "[ramo abc1234] mensagem". Só o hash sai daqui.
    const saida = String(entrada.tool_response?.stdout ?? "");
    linha.commit = [...saida.matchAll(/^\[[^\]\n]* ([\da-f]{7,40})\] /gm)].at(-1)?.[1].slice(0, 12);
  }
  if (esta(config.proprios)) {
    if (edicao) linha.arquivo = caminhoRelativo(dados?.file_path ?? dados?.notebook_path, cwd, git);
    if (evento === "UserPromptSubmit" && typeof entrada.prompt === "string") {
      linha.pedido = resumirPedido(entrada.prompt) || undefined;
    }
  }
  return linha;
}

function gravar(linha) {
  const pasta = pastaDados();
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  chmodSync(pasta, 0o700);
  const arquivo = openSync(join(pasta, `${linha.em.slice(0, 7)}.jsonl`), "a", 0o600);
  try {
    fchmodSync(arquivo, 0o600);
    // Uma única escrita em modo append: sessões simultâneas não se misturam.
    writeSync(arquivo, `${JSON.stringify(linha)}\n`);
  } finally {
    closeSync(arquivo);
  }
}

try {
  const em = new Date().toISOString();
  setTimeout(() => process.exit(0), 2000).unref(); // se o stdin nunca fechar
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  const linha = montarLinha(JSON.parse(Buffer.concat(partes).toString("utf8")), em);
  if (linha) gravar(linha);
} catch {
  // De propósito em silêncio: o registro nunca pode atrapalhar a sessão.
}
process.exitCode = 0;
