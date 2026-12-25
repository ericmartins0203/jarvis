// As mesmas regras na memória (a demo) e num Postgres de verdade, com a migração
// aplicada. O do banco roda quando DATABASE_URL_TESTE está definida.

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { banco } from "@/lib/banco";
import { FUSO_PADRAO as FUSO } from "../tarefas/datas";
import {
  CronometroCorrendo,
  CronometroMudou,
  DiaCheio,
  HoraMudou,
  HoraNaoEncontrada,
  LancamentoMudou,
  SomaEmDobro,
  type RepositorioDeHoras,
} from "./repositorio";
import { HorasNoBanco } from "./repositorio-banco";
import { HorasEmMemoria } from "./repositorio-memoria";
import type { Decisao } from "./tipos";

const URL = process.env.DATABASE_URL_TESTE;
const db = URL ? banco(URL) : undefined;
const DIA = "2026-12-24";
const agora = { ms: Date.parse("2026-12-25T12:00:00-03:00"), fuso: FUSO };
const decisao = (d: Partial<Decisao> = {}): Decisao => ({ data: DIA, projeto: "site", minutos: 60, gravar: 60, jaLancado: 0, ...d });
const manual = { data: DIA, projeto: "site", minutos: 30, nota: undefined };
const contagem = (r: PromiseSettledResult<unknown>[]) => r.map((x) => x.status).sort();

const casos: [string, boolean, () => Promise<RepositorioDeHoras>][] = [
  ["na memória", false, async () => new HorasEmMemoria()],
  ["no banco", !db, async () => {
    await db!.$executeRawUnsafe("TRUNCATE horas, cronometro");
    return new HorasNoBanco(db!);
  }],
];

for (const [nome, pular, criar] of casos) {
  describe.skipIf(pular)(`horas ${nome}`, () => {
    let repo: RepositorioDeHoras;
    beforeEach(async () => void (repo = await criar()));
    const todas = () => repo.listar("2026-01-01", "2027-12-31");

    it("grava a decisão uma vez só, mesmo com duas abas ao mesmo tempo", async () => {
      const gravadas = await Promise.all([1, 2, 3, 4].map((i) => repo.decidir([decisao({ gravar: i * 10 })], agora)));
      expect(gravadas.reduce((a, b) => a + b)).toBe(1);
      expect(await todas()).toHaveLength(1);
      // Confirmar todas: grava só as que faltavam, e a decidida fica como estava.
      const [antes] = await todas();
      expect(await repo.decidir([decisao(), decisao({ projeto: "app" })], agora)).toBe(1);
      expect(await todas()).toContainEqual(antes);
      // O nome escrito de outro jeito é o mesmo projeto.
      expect(await repo.decidir([decisao({ projeto: "Site" })], agora)).toBe(0);
    });

    it("descartar grava 0; apagar a decisão libera a sugestão", async () => {
      await repo.decidir([decisao({ gravar: 0 })], agora);
      const [h] = await todas();
      expect(h).toMatchObject({ minutos: 0, origem: "sugestao", data: DIA });
      await repo.apagar(h.id, h.versao);
      expect(await repo.decidir([decisao()], agora)).toBe(1);
    });

    it("não decide nada se o tempo já lançado mudou", async () => {
      await repo.criar(randomUUID(), { ...manual, projeto: "Site" }, null);
      await expect(repo.decidir([decisao({ projeto: "app" }), decisao()], agora)).rejects.toBeInstanceOf(LancamentoMudou);
      expect(await todas()).toHaveLength(1);
      expect(await repo.decidir([decisao({ jaLancado: 30 })], agora)).toBe(1);
    });

    it("lançar sobre uma sugestão confirmada pede ciência", async () => {
      await repo.decidir([decisao()], agora);
      const id = randomUUID();
      const erro = await repo.criar(id, manual, null).catch((e) => e);
      expect(erro).toBeInstanceOf(SomaEmDobro);
      expect(erro).toMatchObject({ ja: { data: DIA, projeto: "site", minutos: 60 }, origem: "sugestao" });
      await repo.criar(id, { ...manual, projeto: "Site" }, erro.ja);
      const outro = randomUUID();
      await repo.criar(outro, { ...manual, data: "2026-12-23" }, null);
      const h = (await todas()).find((x) => x.id === outro)!;
      await expect(repo.editar(outro, manual, h.versao, null, agora)).rejects.toBeInstanceOf(SomaEmDobro);
      await repo.editar(outro, { ...manual, data: "2026-12-23", minutos: 5 }, h.versao, null, agora);
    });

    it("a ciência só vale para o dia, o projeto e o tempo que a pessoa viu", async () => {
      await repo.decidir([decisao(), decisao({ projeto: "app" }), decisao({ data: "2026-12-23" })], agora);
      const viu = { data: DIA, projeto: "site", minutos: 60 };
      for (const d of [{ ...manual, projeto: "app" }, { ...manual, data: "2026-12-23" }]) {
        await expect(repo.criar(randomUUID(), d, viu)).rejects.toBeInstanceOf(SomaEmDobro);
      }
      await expect(repo.criar(randomUUID(), manual, { ...viu, minutos: 59 })).rejects.toBeInstanceOf(SomaEmDobro);
      await repo.criar(randomUUID(), manual, viu);
      expect(await todas()).toHaveLength(4);
    });

    it("reabrir uma descartada onde já há horas pede ciência; mudar o tempo de uma confirmada, não", async () => {
      await repo.criar(randomUUID(), manual, null);
      await repo.decidir([decisao({ jaLancado: 30, gravar: 0 })], agora);
      const daSugestao = async () => (await todas()).find((h) => h.origem === "sugestao")!;
      const s = await daSugestao();
      const erro = await repo.editar(s.id, { ...s, minutos: 60 }, s.versao, null, agora).catch((e) => e);
      expect(erro).toBeInstanceOf(SomaEmDobro);
      expect(erro).toMatchObject({ ja: { minutos: 30 }, origem: "lancamento" });
      await repo.editar(s.id, { ...s, minutos: 60 }, s.versao, erro.ja, agora);
      const aberta = await daSugestao();
      expect(aberta.minutos).toBe(60);
      await repo.editar(s.id, { ...aberta, minutos: 90 }, aberta.versao, null, agora);
    });

    it("o cronômetro que ainda corre também conta ao reabrir", async () => {
      await repo.decidir([decisao({ gravar: 0 })], agora);
      await repo.comecar("site", new Date("2026-12-24T23:00:00-03:00"));
      const [s] = await todas();
      const erro = await repo.editar(s.id, { ...s, minutos: 60 }, s.versao, null, agora).catch((e) => e);
      expect(erro).toMatchObject({ ja: { minutos: 60 }, origem: "lancamento" });
    });

    it("nenhum dia passa de 24 h, somando os projetos; diminuir pode", async () => {
      const id = randomUUID();
      await repo.criar(id, { ...manual, projeto: "app", minutos: 1400 }, null);
      const erro = await repo.criar(randomUUID(), { ...manual, minutos: 41 }, null).catch((e) => e);
      expect(erro).toBeInstanceOf(DiaCheio);
      expect(erro).toMatchObject({ data: DIA, total: 1441 });
      // Todas ou nenhuma: a de outro dia também não entra.
      await expect(repo.decidir([decisao({ data: "2026-12-23" }), decisao()], agora)).rejects.toBeInstanceOf(DiaCheio);
      expect(await todas()).toHaveLength(1);
      await repo.criar(randomUUID(), { ...manual, minutos: 40 }, null);
      expect(await repo.decidir([decisao({ gravar: 0, jaLancado: 40 })], agora)).toBe(1);
      const h = (await todas()).find((x) => x.id === id)!;
      await expect(repo.editar(id, { ...h, minutos: 1401 }, h.versao, null, agora)).rejects.toBeInstanceOf(DiaCheio);
      await repo.editar(id, { ...h, minutos: 1399 }, h.versao, null, agora);
      // O cronômetro que não coube continua correndo.
      await repo.comecar("site", new Date("2026-12-24T10:00:00-03:00"));
      const c = (await repo.cronometro())!;
      await expect(repo.parar(c.inicio, [{ ...manual, minutos: 2 }])).rejects.toBeInstanceOf(DiaCheio);
      expect(await repo.cronometro()).toEqual(c);
      await repo.parar(c.inicio, [{ ...manual, minutos: 1 }]);
    });

    it("o mesmo pedido repetido não duplica; com outro conteúdo, avisa", async () => {
      const id = randomUUID();
      await Promise.all([repo.criar(id, manual, null), repo.criar(id, manual, null)]);
      expect(await todas()).toHaveLength(1);
      await expect(repo.criar(id, { ...manual, minutos: 99 }, null)).rejects.toBeInstanceOf(HoraMudou);
    });

    it("versão velha não edita nem apaga", async () => {
      const id = randomUUID();
      await repo.criar(id, { ...manual, nota: "nota" }, null);
      const [h] = await todas();
      const tentativas = await Promise.allSettled([1, 2].map((minutos) => repo.editar(id, { ...manual, minutos }, h.versao, null, agora)));
      expect(contagem(tentativas)).toEqual(["fulfilled", "rejected"]);
      await expect(repo.apagar(id, h.versao)).rejects.toBeInstanceOf(HoraMudou);
      const [atual] = await todas();
      // Qual das duas chegou antes, tanto faz.
      expect([1, 2]).toContain(atual.minutos);
      expect(atual).toMatchObject({ nota: undefined, origem: "manual" });
      await repo.apagar(id, atual.versao);
      await expect(repo.apagar(id, atual.versao)).rejects.toBeInstanceOf(HoraNaoEncontrada);
    });

    it("um cronômetro por vez, e parar duas vezes grava uma", async () => {
      const inicio = new Date("2026-12-24T23:00:00.123-03:00");
      expect(contagem(await Promise.allSettled([repo.comecar("site", inicio), repo.comecar("site", inicio)]))).toEqual(["fulfilled", "rejected"]);
      await expect(repo.comecar("app", new Date())).rejects.toBeInstanceOf(CronometroCorrendo);
      const c = (await repo.cronometro())!;
      expect(c).toEqual({ projeto: "site", inicio: inicio.toISOString() });
      // Correndo desde ontem, já conta para o aviso de tempo em dobro.
      await expect(repo.decidir([decisao()], agora)).rejects.toBeInstanceOf(LancamentoMudou);
      await expect(repo.parar(new Date().toISOString(), [])).rejects.toBeInstanceOf(CronometroMudou);
      const paradas = await Promise.allSettled([1, 2].map(() => repo.parar(c.inicio, [manual, { ...manual, data: "2026-12-25" }])));
      expect(contagem(paradas)).toEqual(["fulfilled", "rejected"]);
      expect((await todas()).map((h) => [h.data, h.origem])).toEqual([[DIA, "timer"], ["2026-12-25", "timer"]]);
      expect(await repo.cronometro()).toBeNull();
      expect(await repo.projetos()).toEqual(["site"]);
    });
  });
}

describe.skipIf(!db)("o que o banco recusa, mesmo fora da tela", () => {
  const inserir = (projeto: string, minutos: number, origem: string, nota = "NULL") =>
    db!.$executeRawUnsafe(
      `INSERT INTO horas (id, data, projeto, minutos, origem, nota, atualizada_em) VALUES (gen_random_uuid(), '2026-12-24', '${projeto}', ${minutos}, '${origem}', ${nota}, now())`,
    );
  beforeEach(async () => void (await db!.$executeRawUnsafe("TRUNCATE horas, cronometro")));
  it("segunda sugestão do dia e projeto, minutos fora do dia, zero que não é descarte, texto fora do limite", async () => {
    await inserir("site", 10, "sugestao");
    await expect(inserir("site", 20, "sugestao")).rejects.toThrow(/horas_uma_sugestao/);
    await inserir("site", 20, "manual");
    await inserir("site", 20, "manual");
    for (const m of [-1, 1441]) await expect(inserir("app", m, "sugestao")).rejects.toThrow(/horas_minutos_no_dia/);
    await expect(inserir("app", 0, "timer")).rejects.toThrow(/horas_zero_so_descartada/);
    await expect(inserir("  ", 1, "manual")).rejects.toThrow(/horas_projeto_preenchido/);
    await expect(inserir("app", 1, "manual", `'${"x".repeat(201)}'`)).rejects.toThrow(/horas_nota_curta/);
  });
  it("segundo cronômetro", async () => {
    const por = (id: number) => db!.$executeRawUnsafe(`INSERT INTO cronometro (id, projeto, inicio) VALUES (${id}, 'site', now())`);
    await por(1);
    await expect(por(1)).rejects.toThrow(/cronometro_pkey/);
    await expect(por(2)).rejects.toThrow(/cronometro_um_so/);
  });
});
