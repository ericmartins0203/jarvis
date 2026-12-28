// Confere a instalação do JARVIS neste computador. Uso: npm run conferir
//
// Node puro, sem dependência: funciona antes do `npm install`. A saída é para
// colar numa conversa. Por isso, nada aqui repete o que leu: nem senha, endereço,
// texto de tarefa, nome de projeto ou compromisso, nem mensagem de erro de outro
// programa. Só frases fixas, contas e datas.

import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { arquivoDoClaude, ehNosso, ehObjeto, EVENTOS, lerConfig, pastaDados } from "../atividade/comum.mjs";

const LIMITE_MS = 5_000;
const FUSO = "America/Sao_Paulo";
const SUBIR = "docker compose up -d --build";
const RECRIAR = "docker compose up -d";
const COM_DADO = "Leia antes de colar em algum lugar: o log pode ter dado seu.";

const ok = (texto) => ({ situacao: "ok", texto });
const falta = (texto, ...como) => ({ situacao: "falta", texto, como });
const desligado = (texto, ...como) => ({ situacao: "não ligado", texto, como });

/** Roda um programa sem nunca lançar. O que ele diz no erro não é repetido. */
function rodar(programa, args) {
  return new Promise((resolver) => {
    execFile(programa, args, { timeout: LIMITE_MS, killSignal: "SIGKILL", encoding: "utf8" }, (erro, saida) => {
      resolver({ certo: !erro, codigo: erro?.code ?? 0, naoExiste: erro?.code === "ENOENT", saida: saida ?? "" });
    });
  });
}

const compose = (...args) => rodar("docker", ["compose", ...args]);

/** Com JARVIS_DONO, o app só responde ao dono. Daqui de dentro, quem confere já lê o .env. */
async function pedir(env, caminho) {
  const headers = env.JARVIS_DONO ? { "Tailscale-User-Login": env.JARVIS_DONO } : {};
  try {
    const r = await fetch(`http://127.0.0.1:${env.JARVIS_PORTA || "3000"}${caminho}`, { headers, signal: AbortSignal.timeout(LIMITE_MS), redirect: "manual" });
    return { respondeu: true, status: r.status, corpo: await r.json().catch(() => null) };
  } catch {
    return { respondeu: false };
  }
}

// ---------------------------------------------------------------------------

async function conferirDocker() {
  const r = await rodar("docker", ["info", "--format", "{{.ServerVersion}}"]);
  if (r.certo && r.saida.trim()) return ok("Docker no ar");
  if (r.naoExiste) {
    return falta(
      "Não achei o Docker neste terminal.",
      "Rode pelo terminal do WSL.",
      "No Docker Desktop, ligue a sua distribuição em Settings → Resources → WSL integration.",
    );
  }
  return falta("O Docker está desligado, ou não respondeu.", "Abra o Docker Desktop, espere ele ligar e rode de novo.");
}

function lerEnv() {
  try {
    return parseEnv(readFileSync(".env", "utf8"));
  } catch {
    return null;
  }
}

function conferirEnv(env) {
  if (!env) return falta("O arquivo .env não existe.", "cp .env.example .env", "Depois, troque a senha nas duas linhas.");
  const senha = env.POSTGRES_PASSWORD ?? "";
  if (!senha || senha === "troque-esta-senha") {
    return falta("A senha do banco ainda não foi trocada.", "No .env, troque nas duas linhas: POSTGRES_PASSWORD e DATABASE_URL.");
  }
  if (!/^[A-Za-z0-9]+$/.test(senha)) return falta("A senha do banco tem símbolo.", "No .env, use só letras e números, nas duas linhas.");
  let daUrl;
  try {
    daUrl = new URL(env.DATABASE_URL).password;
  } catch {
    // Sem DATABASE_URL, ou malformada: cai na mensagem abaixo.
  }
  if (daUrl !== senha) return falta("As duas senhas do .env são diferentes.", "Deixe a da DATABASE_URL igual à POSTGRES_PASSWORD.");
  return ok(".env com a senha trocada");
}

/** Um objeto por container. O Compose antigo devolve uma lista; o novo, uma linha por container. */
async function lerContainers() {
  const r = await compose("ps", "-a", "--format", "json");
  if (!r.certo) return null;
  try {
    const texto = r.saida.trim();
    const lista = texto.startsWith("[") ? JSON.parse(texto) : texto.split("\n").filter(Boolean).map((l) => JSON.parse(l));
    return new Map(lista.map((c) => [c.Service, c]));
  } catch {
    return null;
  }
}

function conferirContainers(containers) {
  if (!containers) return falta("O Docker Compose não conseguiu ler o projeto.", "docker compose config -q");
  const [db, migrar, app] = ["db", "migrar", "app"].map((s) => containers.get(s));
  if (!db && !app) return falta("O JARVIS não está no ar.", SUBIR);
  if (db?.Health === "starting" || app?.Health === "starting") {
    return falta("O JARVIS ainda está subindo.", "Espere um minuto e rode de novo.");
  }
  if (db?.Health !== "healthy") return falta("O banco não está de pé.", RECRIAR, "Se continuar: docker compose logs db", COM_DADO);
  if (migrar && migrar.State === "exited" && migrar.ExitCode !== 0) {
    return falta(
      "A última migração do banco falhou.",
      "docker compose logs migrar",
      "O mais comum é a senha do .env ter mudado depois de o banco existir (docs/local.md).",
    );
  }
  if (app?.Health !== "healthy") return falta("O app não está de pé.", RECRIAR, "Se continuar: docker compose logs app", COM_DADO);
  return ok("Banco e app de pé");
}

async function conferirMigracoes() {
  let noCodigo;
  try {
    noCodigo = readdirSync(join("prisma", "migrations"), { withFileTypes: true }).filter((d) => d.isDirectory()).length;
  } catch {
    return falta("Não achei as migrações.", "Rode na pasta do JARVIS.");
  }
  const sql = "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL";
  const r = await compose("exec", "-T", "db", "psql", "-U", "jarvis", "-d", "jarvis", "-XAtc", sql);
  const noBanco = Number(r.saida.trim() || NaN);
  if (!r.certo || !Number.isInteger(noBanco)) return falta("Não consegui perguntar ao banco pelas migrações.", SUBIR);
  const atraso = noCodigo - noBanco;
  if (atraso > 0) return falta(`${atraso === 1 ? "Falta" : "Faltam"} ${atraso} de ${noCodigo} migrações no banco.`, SUBIR);
  if (atraso < 0) return falta("O banco está à frente deste código.", "git pull", SUBIR);
  return ok(`Migrações aplicadas (${noBanco})`);
}

async function conferirTela(env) {
  const r = await pedir(env, "/api/tarefas");
  if (!r.respondeu) return falta("A tela não responde.", "docker compose logs app", COM_DADO);
  if (r.status === 403) return falta("A tela recusou a conferência.", "No .env, confira a JARVIS_DONO e a JARVIS_URL (docs/vps.md).", RECRIAR);
  if (r.status !== 200 || !r.corpo?.modo) {
    return falta("A porta do JARVIS responde, mas não com as tarefas.", "Se outro programa usa essa porta, mude a JARVIS_PORTA no .env.", RECRIAR);
  }
  if (r.corpo.modo === "demo") return falta("A tela está no modo demo, com tarefas fictícias.", "Apague a linha JARVIS_DEMO do .env.", RECRIAR);
  return ok("A tela responde");
}

// ---------------------------------------------------------------------------

/** Os caminhos entre aspas simples do comando que o instalador grava: o Node e o script. */
const caminhosDo = (comando) => [...comando.matchAll(/'((?:[^']|'\\'')*)'/g)].map(([, c]) => c.replaceAll("'\\''", "'"));

function ganchosInstalados() {
  try {
    const { hooks } = JSON.parse(readFileSync(arquivoDoClaude(), "utf8"));
    if (!ehObjeto(hooks)) return [];
    return EVENTOS.flatMap((e) => (Array.isArray(hooks[e]) ? hooks[e] : []).flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : [])).filter(ehNosso).slice(0, 1));
  } catch {
    return [];
  }
}

/** O horário do evento mais recente. As linhas vêm em ordem, mas a última pode estar pela metade. */
function ultimoEvento() {
  let meses;
  try {
    meses = readdirSync(pastaDados()).filter((n) => /^\d{4}-\d{2}\.jsonl$/.test(n)).sort().reverse();
  } catch {
    return undefined;
  }
  for (const mes of meses) {
    let linhas = [];
    try {
      linhas = readFileSync(join(pastaDados(), mes), "utf8").trimEnd().split("\n").reverse();
    } catch {
      // Sem permissão para este mês: tenta o anterior.
    }
    for (const linha of linhas) {
      try {
        const quando = Date.parse(JSON.parse(linha).em);
        if (Number.isFinite(quando)) return quando;
      } catch {
        // Linha ilegível: tenta a anterior.
      }
    }
  }
  return undefined;
}

const diaEHora = (ms) => {
  const f = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${p.day}/${p.month} às ${p.hour}:${p.minute}`;
};

function conferirRegistro() {
  const INSTALAR = "npm run atividade:instalar";
  const ganchos = ganchosInstalados();
  if (ganchos.length === 0) {
    return desligado("Registro de atividade: cada dia sem ele é histórico de horas perdido.", "Defina antes os apelidos dos projetos (docs/atividade.md).", INSTALAR);
  }
  if (ganchos.length < EVENTOS.length || ganchos.some((g) => !caminhosDo(g.command).every((c) => existsSync(c)))) {
    return falta("O registro de atividade está instalado pela metade, ou a pasta mudou de lugar.", INSTALAR);
  }
  try {
    lerConfig();
  } catch {
    return falta("O arquivo de apelidos tem erro, e por isso nada está sendo gravado.", "Corrija o ~/.config/jarvis/atividade.json (docs/atividade.md).");
  }
  const ultimo = ultimoEvento();
  if (ultimo === undefined) {
    return falta("O registro de atividade está instalado, mas ainda não gravou nada.", "Abra o Claude Code num projeto, faça um pedido e rode de novo.");
  }
  return ok(`Registro de atividade ligado, último evento em ${diaEHora(ultimo)}`);
}

async function conferirLeituraDoRegistro(env) {
  if (!env.JARVIS_ATIVIDADE) {
    return desligado("Sugestões de horas: o app não lê o registro.", "No .env: JARVIS_ATIVIDADE=~/.local/share/jarvis/atividade", RECRIAR);
  }
  const r = await compose("exec", "-T", "app", "sh", "-c", '[ -n "$JARVIS_ATIVIDADE" ] || exit 3; ls /atividade >/dev/null 2>&1 || exit 4');
  if (r.certo) return ok("O app lê o registro de atividade");
  if (r.codigo === 3) return falta("O app subiu antes de a JARVIS_ATIVIDADE entrar no .env.", RECRIAR);
  if (r.codigo === 4) {
    return falta("O app não tem permissão para ler o registro.", `No .env: JARVIS_USUARIO=${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`, RECRIAR);
  }
  return falta("Não consegui conferir se o app lê o registro.", RECRIAR);
}

async function conferirAgenda(env) {
  const GUIA = "Passo a passo: docs/google-agenda.md";
  const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO }).format(Date.now());
  const r = await pedir(env, `/api/agenda?de=${hoje}&ate=${hoje}`);
  switch (r.corpo?.estado) {
    case "conectada":
      return r.corpo.desatualizada ? falta("O Google Agenda está conectado, mas não respondeu agora.", "Tente de novo em alguns minutos.") : ok("Google Agenda conectado");
    case "nao-configurada":
      return desligado("Google Agenda", GUIA);
    case "desconectada":
      return falta("O Google Agenda está configurado, mas não conectado.", "Abra a página /agenda do JARVIS e conecte.");
    case "expirada":
      return falta("A conexão com o Google Agenda expirou.", "Abra a página /agenda do JARVIS e reconecte.");
    case "indisponivel":
      return falta("O Google Agenda não respondeu.", GUIA);
    default:
      return falta("Não consegui conferir o Google Agenda.", "docker compose logs app", COM_DADO);
  }
}

// ---------------------------------------------------------------------------

/** Os itens em ordem, e uma frase sobre o que ficou sem conferir. */
async function conferirTudo() {
  const env = lerEnv();
  const docker = await conferirDocker();
  const itens = [docker, conferirEnv(env)];
  const registro = conferirRegistro();

  // O que depende de algo quebrado falharia pelo mesmo motivo: uma frase por problema.
  if (docker.situacao !== "ok") return { itens: [...itens, registro], resto: "Banco, tela e agenda ficam para depois de o Docker ligar." };
  if (!env?.POSTGRES_PASSWORD) return { itens: [...itens, registro], resto: "Banco, tela e agenda ficam para depois de o .env estar pronto." };
  const containers = conferirContainers(await lerContainers());
  itens.push(containers);
  if (containers.situacao !== "ok") return { itens: [...itens, registro], resto: "Migrações, tela e agenda ficam para depois disso." };

  const [migracoes, tela, leitura] = await Promise.all([conferirMigracoes(), conferirTela(env), conferirLeituraDoRegistro(env)]);
  itens.push(migracoes, tela, registro, leitura);
  if (tela.situacao !== "ok") return { itens, resto: "A agenda fica para depois disso." };
  itens.push(await conferirAgenda(env));
  return { itens, resto: "" };
}

function mostrar({ itens, resto }) {
  for (const { situacao, texto, como = [] } of itens) {
    console.log(`${situacao.padEnd(10)}  ${texto}`);
    for (const passo of como) console.log(`${" ".repeat(12)}→ ${passo}`);
  }
  const quantas = itens.filter((i) => i.situacao === "falta").length;
  const conta = quantas === 0 ? "Tudo certo." : quantas === 1 ? "Falta 1 item." : `Faltam ${quantas} itens.`;
  console.log(`\n${[conta, resto].filter(Boolean).join(" ")}`);
  console.log("Pode colar esta saída numa conversa: ela não leva senha, tarefa, projeto nem endereço.");
  process.exitCode = quantas === 0 ? 0 : 1;
}

conferirTudo().then(mostrar).catch(() => {
  // Uma falha nossa também não pode despejar o que estava na memória.
  console.log("falta       Não consegui terminar a conferência.\n            → Rode de novo na pasta do JARVIS, no terminal do WSL.");
  process.exitCode = 1;
});
