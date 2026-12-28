import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// O comando de verdade, contra um `docker` de mentira, um app de mentira e uma
// pasta de usuário temporária. O Docker de verdade é o do CI.

const aqui = (caminho) => fileURLToPath(new URL(caminho, import.meta.url));
const SENHA = "senhaficticia123";
const EM = "2026-12-25T20:40:00.000Z"; // 17:40 em São Paulo
/** O que existe por perto e nunca pode aparecer na saída. */
const SEGREDOS = {
  senha: SENHA, token: "GOCSPX-ficticio", tarefa: "Ligar para a dentista", projeto: "projeto-secreto", apelido: "apelido-secreto",
  compromisso: "Reunião sigilosa", email: "pessoa@exemplo.invalid", endereco: "jarvis.rede-ficticia.ts.net", erro: "FATAL-do-banco",
};

let casa, projeto, bin, servidor, docker, app;

function escrever(arquivo, conteudo) {
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo));
}
const container = (Service, extra = {}) => ({ Service, State: "running", Health: "healthy", ExitCode: 0, ...extra });
const escreverEnv = (extra = {}) => {
  const env = {
    POSTGRES_PASSWORD: SENHA, DATABASE_URL: `postgresql://jarvis:${SENHA}@127.0.0.1:5432/jarvis`, JARVIS_PORTA: String(servidor.address().port),
    GOOGLE_CLIENT_SECRET: SEGREDOS.token, JARVIS_URL: `https://${SEGREDOS.endereco}`, JARVIS_DONO: SEGREDOS.email, JARVIS_ATIVIDADE: "~/.local/share/jarvis/atividade", ...extra,
  };
  escrever(join(projeto, ".env"), Object.entries(env).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}\n`).join(""));
};
const instalarRegistro = () => {
  const r = spawnSync(process.execPath, [aqui("../atividade/instalar.mjs")], { env: ambiente(), encoding: "utf8" });
  expect(r.status).toBe(0);
};
const gravarEvento = (em = EM) =>
  escrever(join(casa, ".local/share/jarvis/atividade", `${em.slice(0, 7)}.jsonl`), `${JSON.stringify({ v: 1, em, evento: "Stop", sessao: "a", projeto: SEGREDOS.projeto })}\n{"v":1,"em":"20`);
const ambiente = () => ({ PATH: bin, HOME: casa, DOCKER_FALSO: JSON.stringify(docker) });

/** Assíncrono: o app de mentira roda neste processo e precisa responder. */
function conferir() {
  return new Promise((resolver) => {
    const inicio = Date.now();
    const p = spawn(process.execPath, [aqui("./conferir.mjs")], { cwd: projeto, env: ambiente() });
    let saida = "";
    for (const canal of [p.stdout, p.stderr]) canal.on("data", (d) => (saida += d));
    p.on("close", (codigo) => resolver({ codigo, saida, ms: Date.now() - inicio, linhas: saida.split("\n") }));
  });
}
const linhasDe = ({ linhas }, situacao) => linhas.filter((l) => l.startsWith(`${situacao.padEnd(10)}  `)).map((l) => l.slice(12));

/** Tudo certo: Docker, app, .env, apelidos e registro. */
function arrumar() {
  rmSync(casa, { recursive: true, force: true });
  for (const m of ["20260101_a", "20260102_b"]) mkdirSync(join(projeto, "prisma/migrations", m), { recursive: true });
  escrever(join(projeto, "prisma/migrations/migration_lock.toml"), "");

  docker = { containers: [container("db"), container("migrar", { State: "exited", Health: "" }), container("app")], migracoes: "2", leitura: 0 };
  escrever(join(bin, "docker"), `#!${process.execPath}
const f = JSON.parse(process.env.DOCKER_FALSO), a = process.argv.slice(2);
process.stderr.write(${JSON.stringify(`${SEGREDOS.erro} ${SEGREDOS.email}\n`)});
if (f.trava) setInterval(() => {}, 1000);
else if (a[0] === "info") { if (f.desligado) process.exit(1); console.log("29.0.0"); }
else if (a.includes("ps")) { if (!f.containers) process.exit(1); console.log(f.lista ? JSON.stringify(f.containers) : f.containers.map((c) => JSON.stringify(c)).join("\\n")); }
else if (a.includes("psql")) { if (f.migracoes === null) process.exit(2); console.log(f.migracoes); }
else if (a.includes("app")) process.exit(f.leitura);
`);
  chmodSync(join(bin, "docker"), 0o755);

  app = { tarefas: { status: 200, corpo: { modo: "banco", tarefas: [{ texto: SEGREDOS.tarefa }] } }, agenda: { estado: "conectada", eventos: [{ titulo: SEGREDOS.compromisso }] } };
  escreverEnv();
  escrever(join(casa, ".config/jarvis/atividade.json"), { apelidos: { [SEGREDOS.projeto]: SEGREDOS.apelido } });
  instalarRegistro();
  gravarEvento();
}

beforeEach(async () => {
  casa = realpathSync(mkdtempSync(join(tmpdir(), "conferir-")));
  projeto = join(casa, "jarvis");
  bin = join(casa, "bin");
  servidor = createServer((pedido, resposta) => {
    let r = pedido.url.startsWith("/api/tarefas") ? app.tarefas : { status: 200, corpo: app.agenda };
    // Como o app de verdade com JARVIS_DONO: sem o cabeçalho certo, nada.
    if (app.dono && pedido.headers["tailscale-user-login"] !== app.dono) r = { status: 403, corpo: "Este JARVIS só abre para o dono." };
    resposta.writeHead(r.status, { "content-type": "application/json" });
    resposta.end(typeof r.corpo === "string" ? r.corpo : JSON.stringify(r.corpo));
  });
  await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  arrumar();
});
afterEach(async () => {
  await new Promise((pronto) => servidor.close(pronto));
  rmSync(casa, { recursive: true, force: true });
});

describe("conferir", () => {
  it("CA-01: com tudo certo, uma linha por item e saída 0", async () => {
    const r = await conferir();
    expect(linhasDe(r, "ok")).toEqual([
      "Docker no ar", ".env com a senha trocada", "Banco e app de pé", "Migrações aplicadas (2)", "A tela responde",
      "Registro de atividade ligado, último evento em 25/12 às 17:40", "O app lê o registro de atividade", "Google Agenda conectado",
    ]);
    expect(r.saida).toContain("Tudo certo.");
    expect(r.codigo).toBe(0);
  });

  it("spec 002: com JARVIS_DONO, se identifica; se o app espera outro dono, diz onde olhar", async () => {
    app.dono = SEGREDOS.email;
    expect((await conferir()).codigo).toBe(0);
    app.dono = "outro-dono";
    const r = await conferir();
    expect(linhasDe(r, "falta")).toEqual(["A tela recusou a conferência."]);
    expect(r.saida).toContain("JARVIS_DONO");
    expect(r.saida).not.toContain(SEGREDOS.email);
  });

  it("CA-01: entende o Compose antigo, que devolve uma lista", async () => {
    docker.lista = true;
    expect((await conferir()).codigo).toBe(0);
  });

  it("CA-02: o que é opcional e não foi ligado não reprova", async () => {
    escreverEnv({ JARVIS_ATIVIDADE: undefined });
    rmSync(join(casa, ".claude"), { recursive: true });
    app.agenda = { estado: "nao-configurada" };
    const r = await conferir();
    expect(linhasDe(r, "não ligado")).toHaveLength(3);
    expect(linhasDe(r, "falta")).toEqual([]);
    expect(r.codigo).toBe(0);
  });

  const quebrados = [
    ["senha do exemplo", () => escreverEnv({ POSTGRES_PASSWORD: "troque-esta-senha" }), "A senha do banco ainda não foi trocada.", "POSTGRES_PASSWORD e DATABASE_URL"],
    ["senha com símbolo", () => escreverEnv({ POSTGRES_PASSWORD: "a@b" }), "A senha do banco tem símbolo.", "só letras e números"],
    ["senhas diferentes", () => escreverEnv({ POSTGRES_PASSWORD: "outra123" }), "As duas senhas do .env são diferentes.", "igual à POSTGRES_PASSWORD"],
    ["nada no ar", () => (docker.containers = []), "O JARVIS não está no ar.", "docker compose up -d --build"],
    ["ainda subindo", () => (docker.containers[2] = container("app", { Health: "starting" })), "O JARVIS ainda está subindo.", "Espere um minuto"],
    ["banco parado", () => (docker.containers[0] = container("db", { State: "exited", Health: "" })), "O banco não está de pé.", "docker compose up -d"],
    ["migração falhou", () => (docker.containers = [container("db"), container("migrar", { State: "exited", Health: "", ExitCode: 1 })]), "A última migração do banco falhou.", "docker compose logs migrar"],
    ["app caiu", () => (docker.containers[2] = container("app", { State: "restarting", Health: "unhealthy" })), "O app não está de pé.", "docker compose logs app"],
    ["migração por aplicar", () => (docker.migracoes = "1"), "Falta 1 de 2 migrações no banco.", "docker compose up -d --build"],
    ["banco à frente", () => (docker.migracoes = "3"), "O banco está à frente deste código.", "git pull"],
    ["demo", () => (app.tarefas.corpo.modo = "demo"), "A tela está no modo demo", "JARVIS_DEMO"],
    ["outro programa na porta", () => (app.tarefas = { status: 200, corpo: "<html>" }), "A porta do JARVIS responde, mas não com as tarefas.", "JARVIS_PORTA"],
    ["app sem a variável", () => (docker.leitura = 3), "O app subiu antes de a JARVIS_ATIVIDADE entrar no .env.", "docker compose up -d"],
    ["pasta sem permissão", () => (docker.leitura = 4), "O app não tem permissão para ler o registro.", `JARVIS_USUARIO=${process.getuid()}:${process.getgid()}`],
    ["agenda expirada", () => (app.agenda = { estado: "expirada" }), "A conexão com o Google Agenda expirou.", "/agenda"],
    ["agenda sem conectar", () => (app.agenda = { estado: "desconectada" }), "O Google Agenda está configurado, mas não conectado.", "/agenda"],
    ["apelidos com erro", () => escrever(join(casa, ".config/jarvis/atividade.json"), `{ "apelidos": ${SEGREDOS.apelido}`), "O arquivo de apelidos tem erro", "atividade.json"],
    ["registro sem evento", () => rmSync(join(casa, ".local"), { recursive: true }), "ainda não gravou nada.", "Abra o Claude Code"],
    ["pasta do JARVIS mudou", () => {
      const settings = join(casa, ".claude/settings.json");
      escrever(settings, { hooks: { SessionStart: [{ hooks: [{ type: "command", command: "'/nao/existe/node' '/nao/existe/registrar.mjs' || true # jarvis-atividade" }] }] } });
    }, "instalado pela metade, ou a pasta mudou de lugar", "npm run atividade:instalar"],
  ];
  it.each(quebrados)("CA-02: %s aparece como falta, com o que fazer, e saída 1", async (_, quebrar, frase, conserto) => {
    quebrar();
    const r = await conferir();
    const faltas = linhasDe(r, "falta");
    expect(faltas).toHaveLength(1);
    expect(faltas[0]).toContain(frase);
    expect(r.saida.slice(r.saida.indexOf(frase))).toContain(conserto);
    expect(r.codigo).toBe(1);
  });

  it("CA-03: com senha, token, tarefa, projeto, compromisso, e-mail e endereço por perto, nada disso aparece", async () => {
    for (const quebrar of [() => {}, ...quebrados.map(([, q]) => q), () => (docker.containers = null), () => (docker.migracoes = null), () => (docker.desligado = true)]) {
      arrumar();
      quebrar();
      const { saida } = await conferir();
      for (const [nome, segredo] of Object.entries(SEGREDOS)) expect(saida, nome).not.toContain(segredo);
      expect(saida).not.toContain(casa);
    }
  }, 60_000);

  it("CA-04: sem Docker, uma frase por problema, e o que não depende dele continua conferido", async () => {
    docker.desligado = true;
    const r = await conferir();
    expect(linhasDe(r, "falta")).toEqual(["O Docker está desligado, ou não respondeu."]);
    expect(linhasDe(r, "ok")).toHaveLength(2);
    expect(r.saida).toContain("ficam para depois de o Docker ligar");
    expect(r.codigo).toBe(1);
  });

  it("CA-04: sem o programa docker, diz onde rodar", async () => {
    rmSync(join(bin, "docker"));
    expect(linhasDe(await conferir(), "falta")).toEqual(["Não achei o Docker neste terminal."]);
  });

  it("CA-04: sem .env", async () => {
    rmSync(join(projeto, ".env"));
    const r = await conferir();
    expect(linhasDe(r, "falta")).toEqual(["O arquivo .env não existe."]);
    expect(r.saida).toContain("cp .env.example .env");
  });

  it("CA-04: com o Docker travado, termina em até 15 s e sem rastro de erro", async () => {
    docker.trava = true;
    const r = await conferir();
    expect(r.ms).toBeLessThan(15_000);
    expect(r.saida).not.toMatch(/at .*\.mjs|Error|node:/);
    expect(linhasDe(r, "falta")).toEqual(["O Docker está desligado, ou não respondeu."]);
  }, 20_000);
});
