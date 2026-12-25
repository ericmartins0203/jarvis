// As mesmas regras na memória (a demo) e num Postgres de verdade, com a migração
// aplicada. O do banco roda quando DATABASE_URL_TESTE está definida.

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { banco } from "@/lib/banco";
import { FUSO_PADRAO as FUSO } from "../tarefas/datas";
import {
  CronometroCorrendo,
  CronometroMudou,
  HoraMudou,
  HoraNaoEncontrada,
  JaConfirmada,
  LancamentoMudou,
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
    });

    it("descartar grava 0; apagar a decisão libera a sugestão", async () => {
      await repo.decidir([decisao({ gravar: 0 })], agora);
      const [h] = await todas();
      expect(h).toMatchObject({ minutos: 0, origem: "sugestao", data: DIA });
      await repo.apagar(h.id, h.versao);
      expect(await repo.decidir([decisao()], agora)).toBe(1);
    });

    it("não decide nada se o tempo já lançado mudou", async () => {
      await repo.criar(randomUUID(), { ...manual, projeto: "Site" }, 0);
      await expect(repo.decidir([decisao({ projeto: "app" }), decisao()], agora)).rejects.toBeInstanceOf(LancamentoMudou);
      expect(await todas()).toHaveLength(1);
      expect(await repo.decidir([decisao({ jaLancado: 30 })], agora)).toBe(1);
    });

    it("lançar sobre uma sugestão confirmada pede ciência", async () => {
      await repo.decidir([decisao()], agora);
      const id = randomUUID();
      const erro = await repo.criar(id, manual, 0).catch((e) => e);
      expect(erro).toBeInstanceOf(JaConfirmada);
      expect(erro.minutos).toBe(60);
      await repo.criar(id, manual, 60);
      const outro = randomUUID();
      await repo.criar(outro, { ...manual, data: "2026-12-23" }, 0);
      const h = (await todas()).find((x) => x.id === outro)!;
      await expect(repo.editar(outro, manual, h.versao, 0)).rejects.toBeInstanceOf(JaConfirmada);
      await repo.editar(outro, { ...manual, data: "2026-12-23", minutos: 5 }, h.versao, 0);
    });

    it("o mesmo pedido repetido não duplica; com outro conteúdo, avisa", async () => {
      const id = randomUUID();
      await Promise.all([repo.criar(id, manual, 0), repo.criar(id, manual, 0)]);
      expect(await todas()).toHaveLength(1);
      await expect(repo.criar(id, { ...manual, minutos: 99 }, 0)).rejects.toBeInstanceOf(HoraMudou);
    });

    it("versão velha não edita nem apaga", async () => {
      const id = randomUUID();
      await repo.criar(id, { ...manual, nota: "nota" }, 0);
      const [h] = await todas();
      const tentativas = await Promise.allSettled([1, 2].map((minutos) => repo.editar(id, { ...manual, minutos }, h.versao, 0)));
      expect(contagem(tentativas)).toEqual(["fulfilled", "rejected"]);
      await expect(repo.apagar(id, h.versao)).rejects.toBeInstanceOf(HoraMudou);
      const [atual] = await todas();
      expect(atual).toMatchObject({ minutos: 1, nota: undefined, origem: "manual" });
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
