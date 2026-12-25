import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FUSO_PADRAO as FUSO } from "../tarefas/datas";
import { lerRegistro } from "./registro";

const SEGUNDA = "2026-03-30";
const AGORA = Date.parse("2026-04-20T12:00:00Z");
let pasta: string;
beforeEach(() => void (pasta = mkdtempSync(join(tmpdir(), "registro-"))));
afterEach(() => {
  chmodSync(pasta, 0o700);
  rmSync(pasta, { recursive: true, force: true });
});

const gravar = (em: string, projeto = "site", evento = "Stop", sessao = "a") =>
  writeFileSync(join(pasta, `${em.slice(0, 7)}.jsonl`), `${JSON.stringify({ v: 1, em, evento, sessao, projeto })}\n`, { flag: "a" });
const ler = (agora = AGORA, segundas = [SEGUNDA]) => lerRegistro(pasta, segundas, agora, FUSO);

describe("registro de atividade", () => {
  it("junta os meses da semana e divide na meia-noite de São Paulo", async () => {
    gravar("2026-04-01T02:55:00.000Z");
    gravar("2026-04-01T03:07:00.000Z", "site", "SessionEnd");
    expect(await ler()).toEqual({
      estado: "ligado",
      ilegiveis: 0,
      tempos: [{ data: "2026-03-31", projeto: "site", minutos: 5 }, { data: "2026-04-01", projeto: "site", minutos: 7 }],
    });
  });

  it("o número de um dia não muda por causa de um evento de dias depois", async () => {
    gravar("2026-04-01T15:00:00.000Z"); // a sessão ficou aberta
    const antes = (await ler()).tempos;
    gravar("2026-04-15T15:00:00.000Z");
    expect(antes).toEqual([{ data: "2026-04-01", projeto: "site", minutos: 15 }]);
    expect((await ler()).tempos).toEqual(antes);
    expect((await ler(AGORA, ["2026-04-13", SEGUNDA])).tempos).toContainEqual(antes[0]);
  });

  it("hoje conta só até agora", async () => {
    gravar("2026-04-01T15:00:00.000Z");
    expect((await ler(Date.parse("2026-04-01T15:04:00Z"))).tempos[0].minutos).toBe(4);
  });

  it("percebe o arquivo que cresceu, só lê os meses da semana e não lê o resto", async () => {
    gravar("2026-04-01T15:00:00.000Z");
    await ler();
    gravar("2026-04-01T15:10:00.000Z", "outro");
    expect((await ler()).tempos).toHaveLength(2);
    mkdirSync(join(pasta, "2026-01.jsonl")); // ler isto daria erro
    expect((await ler()).estado).toBe("ligado");
  });

  it("pula e conta o ilegível; nome só com caractere invisível também", async () => {
    gravar("2026-04-01T15:00:00.000Z", " site\u200b ");
    gravar("2026-04-01T15:00:00.000Z", "\u200b");
    writeFileSync(join(pasta, "2026-04.jsonl"), '{"v":1,"em"\nnull\n', { flag: "a" });
    expect(await ler()).toMatchObject({ ilegiveis: 3, tempos: [{ projeto: "site" }] });
  });

  it("maiúscula e minúscula são o mesmo projeto: junta o tempo, sem dobrar, com o primeiro nome", async () => {
    gravar("2026-04-01T15:00:00.000Z", "Site", "SessionStart", "a");
    gravar("2026-04-01T15:05:00.000Z", "site", "SessionStart", "b");
    gravar("2026-04-01T15:10:00.000Z", "Site", "SessionEnd", "a");
    gravar("2026-04-01T15:12:00.000Z", "site", "SessionEnd", "b");
    expect((await ler()).tempos).toEqual([{ data: "2026-04-01", projeto: "Site", minutos: 12 }]);
  });

  it("o que falta ou não abre vira estado, nunca erro", async () => {
    const estado = async (valor?: string) => (await lerRegistro(valor, [SEGUNDA], AGORA, FUSO)).estado;
    expect(await estado()).toBe("desligado");
    expect(await estado("  ")).toBe("desligado");
    expect(await estado("/dev/null")).toBe("sem-pasta");
    expect(await estado(join(pasta, "nada"))).toBe("sem-pasta");
    expect(await estado(pasta)).toBe("ligado");
    mkdirSync(join(pasta, "2026-04.jsonl"));
    expect(await ler()).toEqual({ estado: "erro", ilegiveis: 0, tempos: [] });
  });

  it.skipIf(process.getuid?.() === 0)("pasta fechada para este usuário vira sem-permissao", async () => {
    chmodSync(pasta, 0);
    expect((await ler()).estado).toBe("sem-permissao");
  });
});
