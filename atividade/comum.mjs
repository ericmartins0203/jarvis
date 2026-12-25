// O que o hook, o resumo e o instalador têm em comum: onde ficam os dados e a configuração.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

// Pela convenção XDG, um caminho relativo na variável é ignorado.
const base = (variavel, padrao) =>
  isAbsolute(process.env[variavel] ?? "") ? process.env[variavel] : join(homedir(), padrao);

export const pastaDados = () => join(base("XDG_DATA_HOME", ".local/share"), "jarvis", "atividade");
export const arquivoConfig = () => join(base("XDG_CONFIG_HOME", ".config"), "jarvis", "atividade.json");

/** O settings.json do Claude Code, e a marca que diz quais ganchos dele são nossos. */
export const arquivoDoClaude = () => resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json");
export const MARCA = "# jarvis-atividade";
/** Os eventos em que o hook entra. */
export const EVENTOS = ["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop", "SessionEnd"];
export const ehNosso = (h) => typeof h?.command === "string" && h.command.endsWith(MARCA);

export const ehObjeto = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const ehListaDeTextos = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Sem arquivo, vale o padrão (nada é próprio). Com arquivo errado, lança: melhor não gravar do que ignorar o "ignorar". */
export function lerConfig() {
  let texto;
  try {
    texto = readFileSync(arquivoConfig(), "utf8");
  } catch (erro) {
    if (erro.code === "ENOENT") return { proprios: [], apelidos: {}, ignorar: [] };
    throw erro;
  }
  const lido = JSON.parse(texto);
  if (!ehObjeto(lido)) throw new Error("a configuração precisa ser um objeto");
  const { proprios = [], apelidos = {}, ignorar = [] } = lido;
  if (!ehListaDeTextos(proprios) || !ehListaDeTextos(ignorar)) {
    throw new Error('"proprios" e "ignorar" precisam ser listas de textos');
  }
  if (!ehObjeto(apelidos) || !ehListaDeTextos(Object.values(apelidos))) {
    throw new Error('"apelidos" precisa ser um objeto de textos');
  }
  return { proprios, apelidos, ignorar };
}
