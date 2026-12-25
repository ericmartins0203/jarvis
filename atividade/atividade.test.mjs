import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { calcularTempos, dividirPorDia, noFuso } from "./calculo.mjs";

const script = (nome) => fileURLToPath(new URL(`./${nome}.mjs`, import.meta.url));
let casa, env, dados, settings;

beforeEach(() => {
  casa = realpathSync(mkdtempSync(join(tmpdir(), "atividade-")));
  env = {
    PATH: process.env.PATH,
    HOME: casa,
    XDG_DATA_HOME: join(casa, "dados"),
    XDG_CONFIG_HOME: join(casa, "config"),
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
  dados = join(casa, "dados/jarvis/atividade");
  settings = join(casa, ".claude/settings.json");
});
afterEach(() => rmSync(casa, { recursive: true, force: true }));

function escrever(arquivo, conteudo) {
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo, null, 2));
}
const configurar = (config) => escrever(join(casa, "config/jarvis/atividade.json"), config);
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@exemplo.invalid", ...args], { cwd, env, encoding: "utf8" });
function repo(nome) {
  const pasta = join(casa, "code", nome);
  mkdirSync(pasta, { recursive: true });
  git(pasta, "init", "-q", "-b", "main");
  return pasta;
}

// Entradas no formato que o Claude Code manda ao hook (referência: versão 2.1).
const evento = (cwd, hook_event_name, extra = {}) => ({
  session_id: "3f0c1f6e-0000-4000-8000-000000000001",
  transcript_path: "/home/teste/.claude/projects/x/3f0c1f6e.jsonl",
  cwd,
  hook_event_name,
  ...extra,
});
const inicio = (cwd) => evento(cwd, "SessionStart", { source: "startup" });
const pedido = (cwd, prompt) => evento(cwd, "UserPromptSubmit", { permission_mode: "default", prompt });
const edicao = (cwd, file_path, tool_name = "Edit") =>
  evento(cwd, "PostToolUse", {
    tool_name,
    tool_input: { file_path, old_string: "CONTEUDO-ANTIGO", new_string: "CONTEUDO-NOVO" },
    tool_response: { filePath: file_path, structuredPatch: ["CONTEUDO-NOVO"] },
  });
const bash = (cwd, command, stdout = "") =>
  evento(cwd, "PostToolUse", {
    tool_name: "Bash",
    tool_input: { command, description: "DESCRICAO" },
    tool_response: { stdout, stderr: "", interrupted: false, isImage: false },
  });

function registrar(entrada) {
  const input = typeof entrada === "string" ? entrada : JSON.stringify(entrada);
  const r = spawnSync(process.execPath, [script("registrar")], { env, encoding: "utf8", input, timeout: 5000 });
  expect([r.status, r.stdout, r.stderr]).toEqual([0, "", ""]);
}
const bruto = () =>
  existsSync(dados) ? readdirSync(dados).map((n) => readFileSync(join(dados, n), "utf8")).join("") : "";
const linhas = () => bruto().split("\n").filter(Boolean).map((l) => JSON.parse(l));

describe("registrar", () => {
  it("grava os cinco eventos com os campos do contrato, em pasta 0700 e arquivo 0600", () => {
    const p = repo("site-ficticio");
    registrar(inicio(p));
    registrar(pedido(p, "oi"));
    registrar(edicao(p, join(p, "a.ts")));
    registrar(evento(p, "Stop", { stop_hook_active: false, last_assistant_message: "RESPOSTA" }));
    registrar(evento(p, "SessionEnd", { reason: "prompt_input_exit" }));

    const l = linhas();
    expect(l.map((x) => x.evento)).toEqual(["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop", "SessionEnd"]);
    expect(l[0]).toEqual({
      v: 1,
      em: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      evento: "SessionStart",
      sessao: "3f0c1f6e-0000-4000-8000-000000000001",
      projeto: "site-ficticio",
    });
    const [arquivo] = readdirSync(dados);
    expect(arquivo).toBe(`${l[0].em.slice(0, 7)}.jsonl`);
    expect(statSync(dados).mode & 0o777).toBe(0o700);
    expect(statSync(join(dados, arquivo)).mode & 0o777).toBe(0o600);
  });

  it("por padrão, não grava ramo, arquivo, pedido, conteúdo, comando, saída nem mensagem", () => {
    const p = repo("site-ficticio");
    git(p, "checkout", "-q", "-b", "RAMO-SIGILOSO");
    configurar({ proprios: ["jarvis"] });
    registrar(pedido(p, "PEDIDO-SIGILOSO"));
    registrar(edicao(p, join(p, "ARQUIVO-SIGILOSO.ts")));
    registrar(bash(p, "git commit -m 'MENSAGEM'", "[main abc1234] MENSAGEM\n 1 file changed"));
    expect(linhas()).toHaveLength(3);
    expect(linhas()[2].commit).toBe("abc1234");
    expect(bruto()).not.toMatch(/SIGILOSO|CONTEUDO|MENSAGEM|DESCRICAO|git commit|transcript/);
  });

  it("no projeto próprio, grava o ramo e o arquivo relativo, mas nunca o pedido", () => {
    const p = repo("jarvis");
    configurar({ proprios: ["jarvis"] });
    registrar(pedido(p, "PEDIDO-SIGILOSO"));
    registrar(edicao(join(p, "src"), join(p, "src/a.ts"), "Write"));
    registrar(
      evento(p, "PostToolUse", { tool_name: "NotebookEdit", tool_input: { notebook_path: join(p, "n.ipynb"), new_source: "CONTEUDO" } }),
    );
    registrar(bash(p, "git commit -m 'MENSAGEM'", "[main abc1234] MENSAGEM"));
    expect(linhas().map((x) => [x.ramo, x.arquivo])).toEqual([
      ["main", undefined],
      ["main", "src/a.ts"],
      ["main", "n.ipynb"],
      ["main", undefined],
    ]);
    expect(bruto()).not.toMatch(/SIGILOSO|CONTEUDO|MENSAGEM/);
  });

  it("com o .git que não resolve, para ali, usa o nome da pasta e nunca trata como próprio", () => {
    const p = repo("jarvis");
    const wt = join(p, "wt-windows");
    const homonimo = join(casa, "outra/jarvis");
    escrever(join(wt, ".git"), "gitdir: C:/code/jarvis/.git/worktrees/wt-windows\n");
    escrever(join(homonimo, ".git"), "gitdir: C:/code/x\n");
    configurar({ proprios: ["jarvis", "wt-windows"] });
    registrar(edicao(join(wt, "src"), join(wt, "src/a.ts")));
    registrar(edicao(homonimo, join(homonimo, "a.ts")));
    registrar(edicao(p, join(homonimo, "a.ts"))); // sessão no próprio de verdade
    expect(linhas().map(({ projeto, ramo, arquivo }) => [projeto, ramo, arquivo])).toEqual([
      ["wt-windows", undefined, undefined],
      ["jarvis", undefined, undefined],
      ["jarvis", "main", undefined],
    ]);
  });

  it("ignora o pedido que o Claude Code disparou sozinho", () => {
    for (const source of ["loop_wakeup", "schedule_wakeup"]) registrar({ ...pedido(casa, "x"), source });
    expect(linhas()).toEqual([]);
    registrar({ ...pedido(casa, "x"), source: "user" });
    expect(linhas()).toHaveLength(1);
  });

  it("procura o commit só no começo do comando", () => {
    registrar(bash(casa, `${" ".repeat(1900)}git commit`));
    registrar(bash(casa, `${" ".repeat(2000)}git commit`));
    expect(linhas()).toHaveLength(1);
  });

  it("não perde a linha seguinte a uma que ficou pela metade", () => {
    registrar(inicio(casa));
    const arquivo = join(dados, readdirSync(dados)[0]);
    writeFileSync(arquivo, '{"v":1,"em"', { flag: "a" });
    registrar(inicio(casa));
    registrar(inicio(casa));
    const l = bruto().split("\n");
    expect(l).toHaveLength(5);
    expect(l[1]).toBe('{"v":1,"em"');
    expect(JSON.parse(l[2]).evento).toBe("SessionStart");
  });

  it("não vaza o arquivo de outro projeto editado a partir do próprio, nem aninhado", () => {
    const p = repo("jarvis");
    const outro = repo("jarvis/cliente-ficticio");
    configurar({ proprios: ["jarvis"] });
    registrar(edicao(p, join(outro, "a.ts")));
    registrar(edicao(p, join(casa, "solto.ts")));
    expect(linhas().map((x) => x.arquivo)).toEqual([undefined, undefined]);
  });

  it("worktree conta como o repo principal; sem git, vale o nome da pasta", () => {
    const p = repo("jarvis");
    configurar({ proprios: ["jarvis", "puro"] });
    git(p, "commit", "-q", "--allow-empty", "-m", "x");
    const wt = join(casa, "code/wt-outra");
    git(p, "worktree", "add", "-q", "-b", "outra/ideia", wt);
    git(p, "clone", "-q", "--bare", p, join(casa, "code/puro.git"));
    const wtBare = join(casa, "code/wt-puro");
    git(join(casa, "code/puro.git"), "worktree", "add", "-q", wtBare);
    const solta = join(casa, "solta");
    mkdirSync(solta);

    registrar(inicio(wt));
    registrar(edicao(p, join(wt, "src/a.ts"))); // sessão no principal, edição na worktree
    registrar(inicio(wtBare));
    registrar(inicio(solta));
    git(p, "checkout", "-q", "--detach");
    registrar(inicio(p));
    expect(linhas().map(({ projeto, ramo, arquivo }) => [projeto, ramo, arquivo])).toEqual([
      ["jarvis", "outra/ideia", undefined],
      ["jarvis", "main", "src/a.ts"],
      ["puro", "wt-puro", undefined],
      ["solta", undefined, undefined],
      ["jarvis", undefined, undefined],
    ]);
  });

  it("lê o hash da saída de um commit de verdade e ignora outros comandos", () => {
    const p = repo("site-ficticio");
    registrar(bash(p, "npm test", "[main abc1234] x"));
    registrar(bash(p, "git log && echo commit"));
    registrar(evento(p, "PostToolUse", { tool_name: "Read", tool_input: { file_path: join(p, "a") } }));
    expect(linhas()).toEqual([]);

    const saida = git(p, "commit", "--allow-empty", "-m", "primeiro");
    registrar(bash(p, `cd ${p} && git -c a.b=c commit --allow-empty -m "$(cat <<'F'\nprimeiro\nF\n)"`, saida));
    registrar(bash(p, "git commit -q -m x"));
    expect(linhas().map((x) => x.commit)).toEqual([git(p, "rev-parse", "--short", "HEAD").trim(), undefined]);
  });

  it("aplica apelidos e não grava nada dos ignorados", () => {
    configurar({ apelidos: { "pasta-longa": "curto" }, ignorar: ["fora", "curto-fora"] });
    registrar(inicio(repo("pasta-longa")));
    registrar(inicio(repo("fora")));
    registrar(inicio(repo("constructor")));
    expect(linhas().map((x) => x.projeto)).toEqual(["curto", "constructor"]);
  });

  it.each(["{", "[]", '{"proprios":"jarvis"}', '{"ignorar":[1]}', '{"apelidos":{"a":1}}'])(
    "com a configuração errada (%s), não grava, e o resumo avisa",
    (texto) => {
      configurar(texto);
      registrar(inicio(repo("jarvis")));
      expect(linhas()).toEqual([]);
      expect(resumo()).toContain("nada está sendo gravado");
    },
  );

  it("fica em silêncio com entrada inválida", () => {
    for (const texto of ["", "{", "null", "[]", '"x"', "{}", '{"hook_event_name":"Stop"}', '{"hook_event_name":"Outro","session_id":"a"}']) {
      registrar(texto);
    }
    registrar({ ...pedido(casa, "x"), prompt: 1 });
    registrar({ ...bash(casa, "git commit"), tool_response: null });
    registrar({ ...edicao(casa, "x"), tool_input: null });
    expect(linhas()).toHaveLength(3);
  });

  it("fica em silêncio quando não consegue gravar", () => {
    escrever(join(casa, "dados"), "um arquivo no lugar da pasta");
    registrar(inicio(casa));
    symlinkSync(join(casa, "sumiu/dados"), join(casa, "link-quebrado"));
    env.XDG_DATA_HOME = join(casa, "link-quebrado");
    registrar(inicio(casa));
  });

  it("fica em silêncio com o disco cheio", () => {
    // Limite de tamanho zero: abrir funciona e a escrita falha, como num disco cheio.
    const r = spawnSync("sh", ["-c", `ulimit -f 0; exec "${process.execPath}" "${script("registrar")}"`], {
      env,
      encoding: "utf8",
      input: JSON.stringify(inicio(casa)),
    });
    expect([r.status, r.stdout, r.stderr]).toEqual([0, "", ""]);
    expect(readdirSync(dados)).toHaveLength(1);
    expect(bruto()).toBe("");
  });

  it("desiste sozinho se a entrada nunca terminar", async () => {
    const filho = spawn(process.execPath, [script("registrar")], { env, stdio: ["pipe", "ignore", "ignore"] });
    filho.stdin.write("{");
    expect(await new Promise((ok) => filho.on("exit", ok))).toBe(0);
  });

  it("60 processos ao mesmo tempo não misturam linhas", async () => {
    const p = repo("jarvis");
    configurar({ proprios: ["jarvis"] });
    await Promise.all(
      Array.from({ length: 60 }, (_, i) => {
        const filho = spawn(process.execPath, [script("registrar")], { env, stdio: ["pipe", "ignore", "ignore"] });
        filho.stdin.end(JSON.stringify({ ...pedido(p, "x"), session_id: `s${i}` }));
        return new Promise((ok) => filho.on("exit", ok));
      }),
    );
    expect(new Set(linhas().map((x) => x.sessao)).size).toBe(60);
    expect(linhas()).toHaveLength(60);
  }, 30_000);
});

function rodar(nome, ...args) {
  return spawnSync(process.execPath, [script(nome), ...args], { env, encoding: "utf8" });
}
function resumo(...args) {
  const r = rodar("resumo", ...args);
  expect([r.status, r.stderr]).toEqual([0, ""]);
  return r.stdout;
}

describe("instalar", () => {
  const instalar = (...args) => rodar("instalar", ...args);
  const lido = () => JSON.parse(readFileSync(settings, "utf8"));
  const copias = () => readdirSync(dirname(settings)).filter((n) => n.endsWith(".bak"));
  const alheio = { type: "command", command: "echo alheio" };
  const original = {
    model: "opus",
    hooks: {
      PreToolUse: [{ matcher: "Bash", hooks: [alheio] }],
      Stop: [{ hooks: [alheio] }],
    },
    permissions: { allow: ["Bash(ls)"] },
  };

  it("cria o arquivo quando não existe, e remover desfaz", () => {
    expect(instalar().status).toBe(0);
    expect(Object.keys(lido().hooks)).toEqual(["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop", "SessionEnd"]);
    expect(instalar("--remover").status).toBe(0);
    expect(lido()).toEqual({});
  });

  it("preserva o que é alheio, guarda cópia, é idempotente e remover volta ao original", () => {
    escrever(settings, original);
    chmodSync(settings, 0o640);
    const antes = readFileSync(settings, "utf8");
    const r = instalar();
    expect(r.stdout).toContain("+ Stop");
    expect(lido()).toMatchObject({ model: "opus", permissions: original.permissions });
    expect(lido().hooks.PreToolUse).toEqual(original.hooks.PreToolUse);
    expect(lido().hooks.Stop[0]).toEqual(original.hooks.Stop[0]);
    expect(lido().hooks.Stop).toHaveLength(2);
    expect(statSync(settings).mode & 0o777).toBe(0o640);
    expect(copias()).toHaveLength(1);
    expect(readFileSync(join(dirname(settings), copias()[0]), "utf8")).toBe(antes);

    const instalado = readFileSync(settings, "utf8");
    expect(instalar().stdout).toContain("já está instalado");
    expect(readFileSync(settings, "utf8")).toBe(instalado);
    expect(copias()).toHaveLength(1);

    instalar("--remover");
    expect(readFileSync(settings, "utf8")).toBe(`${antes}\n`);
    expect(instalar("--remover").stdout).toContain("não está instalado");
    expect(copias()).toHaveLength(2);
  });

  it("atualiza um hook antigo dele e não tira o alheio do mesmo grupo", () => {
    const antigo = { type: "command", command: "node /pasta/antiga/registrar.mjs # jarvis-atividade" };
    escrever(settings, { hooks: { Stop: [{ hooks: [alheio, antigo] }] } });
    expect(instalar().stdout).toContain("~ Stop");
    expect(lido().hooks.Stop).toHaveLength(2);
    expect(lido().hooks.Stop[0]).toEqual({ hooks: [alheio] });
    instalar("--remover");
    expect(lido()).toEqual({ hooks: { Stop: [{ hooks: [alheio] }] } });
  });

  it("--simular não grava, instalando ou removendo", () => {
    expect(instalar("--simular").stdout).toContain("nada foi gravado");
    expect(existsSync(dirname(settings))).toBe(false);
    instalar();
    const instalado = readFileSync(settings, "utf8");
    expect(instalar("--remover", "--simular").stdout).toContain("- Stop");
    expect(readFileSync(settings, "utf8")).toBe(instalado);
  });

  it.each(["{ // comentário\n}", "", "[]", '{"hooks":[]}', '{"hooks":{"Stop":{}}}'])("recusa %j sem alterar", (texto) => {
    escrever(settings, texto);
    const r = instalar();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Nada foi alterado");
    expect(readFileSync(settings, "utf8")).toBe(texto);
    expect(readdirSync(dirname(settings))).toEqual(["settings.json"]);
  });

  it("recusa opção desconhecida, em vez de instalar", () => {
    expect(instalar("--simula").status).toBe(1);
    expect(existsSync(settings)).toBe(false);
  });

  it("recusa o settings.json que é um link quebrado", () => {
    mkdirSync(dirname(settings));
    symlinkSync(join(casa, "sumiu.json"), settings);
    const r = instalar();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("link");
    expect(lstatSync(settings).isSymbolicLink()).toBe(true);
    expect(existsSync(join(casa, "sumiu.json"))).toBe(false);
  });

  it("respeita o CLAUDE_CONFIG_DIR", () => {
    env.CLAUDE_CONFIG_DIR = join(casa, "outro-claude");
    expect(instalar().status).toBe(0);
    expect(existsSync(settings)).toBe(false);
    expect(readFileSync(join(casa, "outro-claude/settings.json"), "utf8")).toContain("jarvis-atividade");
  });

  it("mantém o link simbólico", () => {
    const real = join(casa, "dotfiles/settings.json");
    escrever(real, original);
    mkdirSync(dirname(settings));
    symlinkSync(real, settings);
    instalar();
    expect(lstatSync(settings).isSymbolicLink()).toBe(true);
    expect(readFileSync(real, "utf8")).toContain("jarvis-atividade");
  });

  it("o comando instalado grava pelo shell e sai com 0 mesmo se o script sumir", () => {
    instalar();
    const { command } = lido().hooks.Stop[0].hooks[0];
    const pelaShell = (c) => {
      const r = spawnSync("sh", ["-c", c], { env, encoding: "utf8", input: JSON.stringify(inicio(casa)) });
      expect([r.status, r.stdout, r.stderr]).toEqual([0, "", ""]);
    };
    pelaShell(command);
    expect(linhas()).toHaveLength(1);
    pelaShell(command.replace("registrar.mjs", "sumiu.mjs"));
    pelaShell(command.replace(process.execPath, "/nao/existe/node"));
    expect(linhas()).toHaveLength(1);
  });
});

describe("resumo", () => {
  const gravar = (...eventos) => {
    for (const [em, projeto, sessao = "a", evento = "Stop"] of eventos) {
      const arquivo = join(dados, `${em.slice(0, 7)}.jsonl`);
      mkdirSync(dados, { recursive: true });
      writeFileSync(arquivo, `${JSON.stringify({ v: 1, em, evento, sessao, projeto })}\n`, { flag: "a" });
    }
  };
  const TUDO = ["--dias", "9999"];
  const tabela = () => resumo(...TUDO).split("\n").filter((l) => /^(\d{4}-| {2})/.test(l)).map((l) => l.trim());

  it("limita cada intervalo a 15 min e não soma em dobro sessões simultâneas", () => {
    gravar(
      ["2026-03-10T13:00:00.000Z", "jarvis", "a"],
      ["2026-03-10T13:10:00.000Z", "jarvis", "a"],
      ["2026-03-10T13:05:00.000Z", "jarvis", "b"], // fora de ordem, dentro da outra sessão
      ["2026-03-10T13:12:00.000Z", "jarvis", "b"],
      ["2026-03-10T16:00:00.000Z", "jarvis", "a"], // pausa longa: conta 15 min
      ["2026-03-10T13:00:00.000Z", "site-ficticio", "c"],
      ["2026-03-10T13:08:00.000Z", "site-ficticio", "c"],
    );
    expect(tabela()).toEqual(["2026-03-10", "0h27  jarvis", "0h08  site-ficticio"]);
    expect(resumo(...TUDO)).toContain("É uma estimativa");
  });

  const as = (hora, ...resto) => [`2026-03-10T${hora}:00.000Z`, "jarvis", ...resto];

  it("não conta depois do SessionEnd, e só o SessionStart reabre a sessão", () => {
    gravar(
      as("13:00", "a", "SessionStart"),
      as("13:10", "a", "SessionEnd"), // 10 min
      as("13:11", "a", "Stop"), // atrasado: não reabre
      as("13:20", "a", "SessionStart"), // a pausa não conta
      as("13:24", "a", "Stop"), // 4 min
      as("13:25", "a", "SessionEnd"), // 1 min
      as("18:00", "b", "SessionStart"),
    );
    expect(tabela()).toEqual(["2026-03-10", "0h15  jarvis"]);
  });

  it("com outra sessão aberta, conta até 15 min depois do último evento dela", () => {
    gravar(
      as("13:00", "b"),
      as("13:05", "a"),
      as("13:10", "a", "SessionEnd"), // b segue aberta até 13:15
      as("14:00", "c"),
    );
    expect(tabela()).toEqual(["2026-03-10", "0h15  jarvis"]);
  });

  it("não conta por causa de uma sessão esquecida, sem SessionEnd", () => {
    gravar(as("10:00", "esquecida"), as("13:00", "a"), as("13:05", "a", "SessionEnd"), as("14:00", "c"));
    expect(tabela()).toEqual(["2026-03-10", "0h20  jarvis"]); // 15 da esquecida + 5
  });

  it("divide na meia-noite de São Paulo, mesmo na virada do mês em UTC", () => {
    gravar(
      ["2026-04-01T02:55:00.500Z", "jarvis"], // 31/03, 23h55
      ["2026-04-01T03:07:00.500Z", "jarvis"], // 01/04, 0h07
      ["2026-03-31T23:59:00.000Z", "site-ficticio"], // 20h59: outro arquivo, mesmo dia
      ["2026-04-01T00:04:00.000Z", "site-ficticio"],
    );
    expect(tabela()).toEqual(["2026-03-31", "0h05  site-ficticio", "0h05  jarvis", "2026-04-01", "0h07  jarvis"]);
  });

  it("--dias 1 mostra só hoje; o padrão são 7 dias", () => {
    const ha = (dias) => new Date(Date.now() - dias * 86_400_000).toISOString();
    gravar([ha(0), "de-hoje"], [ha(6), "de-seis-dias"], [ha(7), "de-sete-dias"]);
    expect(resumo("--dias", "1")).toMatch(/de-hoje/);
    expect(resumo("--dias", "1")).not.toMatch(/de-seis/);
    expect(resumo()).toMatch(/de-seis/);
    expect(resumo()).not.toMatch(/de-sete/);
  });

  it("pula linha ilegível, aceita pasta vazia e recusa --dias inválido", () => {
    expect(resumo()).toContain("Nenhuma atividade");
    gravar(["2026-03-10T13:00:00.000Z", "jarvis"]);
    writeFileSync(join(dados, "2026-03.jsonl"), '{"v":1,"em"\nnull\n', { flag: "a" });
    expect(resumo(...TUDO)).toContain("puladas: 2");
    for (const dias of ["0", "-1", "abc", "1.5"]) expect(rodar("resumo", `--dias=${dias}`).status).toBe(1);
    expect(rodar("resumo", "--outra").status).toBe(1);
  });
});

describe("cálculo (o mesmo do app)", () => {
  const e = (em, projeto = "jarvis", evento = "Stop", sessao = "a") => ({ instante: Date.parse(em), evento, sessao, projeto });
  const emMinutos = (tempos) => [...tempos].map(([dia, p]) => [dia, Object.fromEntries([...p].map(([nome, ms]) => [nome, ms / 60_000]))]);

  it("com `agora`, conta o fim em aberto até lá ou até 15 min, dividindo na meia-noite", () => {
    const eventos = [e("2026-04-01T02:50:00Z")]; // 23h50 em São Paulo
    const contar = (agora) => emMinutos(calcularTempos(eventos, { agora: Date.parse(agora) }));
    expect(emMinutos(calcularTempos(eventos))).toEqual([["2026-03-31", { jarvis: 0 }]]);
    expect(contar("2026-04-01T02:54:00Z")).toEqual([["2026-03-31", { jarvis: 4 }]]);
    expect(contar("2026-04-09T00:00:00Z")).toEqual([["2026-03-31", { jarvis: 10 }], ["2026-04-01", { jarvis: 5 }]]);
    eventos.push(e("2026-04-01T02:52:00Z", "jarvis", "SessionEnd"));
    expect(contar("2026-04-09T00:00:00Z")).toEqual([["2026-03-31", { jarvis: 2 }]]);
  });

  it("acerta o dia no quarto de hora, em fusos quebrados e no horário de verão", () => {
    for (const [fuso, em, dia, minutos] of [
      ["America/Sao_Paulo", "2026-04-01T02:59:59.500Z", "2026-03-31", 0.5 / 60],
      ["America/Sao_Paulo", "2026-04-01T03:00:00Z", "2026-04-01", 1440],
      ["Asia/Kathmandu", "2026-04-01T18:14:00Z", "2026-04-01", 1],
      ["Asia/Kathmandu", "2026-04-01T18:15:00Z", "2026-04-02", 1440],
      ["America/New_York", "2026-03-08T07:00:00Z", "2026-03-08", 1260],
    ]) {
      const r = noFuso(Date.parse(em), fuso);
      expect(r.dia).toBe(dia);
      expect(r.ateMeiaNoite / 60_000).toBeCloseTo(minutos, 6);
    }
    expect(dividirPorDia(Date.parse("2026-04-01T02:00:00Z"), Date.parse("2026-04-02T04:00:00Z")).map((x) => [x.dia, x.ms / 3_600_000])).toEqual([
      ["2026-03-31", 1], ["2026-04-01", 24], ["2026-04-02", 1],
    ]);
  });
});
