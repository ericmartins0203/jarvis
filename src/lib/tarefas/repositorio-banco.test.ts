// Testes contra um Postgres de verdade, com a migração aplicada.
// Rodam quando DATABASE_URL_TESTE está definida (o CI sempre define).
// Local: DATABASE_URL_TESTE=postgresql://jarvis:jarvis@127.0.0.1:5432/jarvis_teste npm test

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { banco } from "@/lib/banco";
import { TarefaMudou } from "./repositorio";
import { RepositorioNoBanco } from "./repositorio-banco";
import type { DadosTarefa } from "./tipos";

const URL = process.env.DATABASE_URL_TESTE;
const HOJE = "2026-12-18";
const base: DadosTarefa = { texto: "Tarefa fictícia", prio: "media", status: "a_fazer" };

describe.skipIf(!URL)("RepositorioNoBanco", () => {
  const db = URL ? banco(URL) : (undefined as never);
  const repo = new RepositorioNoBanco(db);

  beforeEach(async () => {
    await db.$executeRawUnsafe("TRUNCATE tarefas, mudancas RESTART IDENTITY");
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  it("grava e lê de volta data, hora e estimativa sem mudar o dia", async () => {
    // 23:30 em São Paulo já é outro dia em UTC: o dia e a hora não podem escorregar.
    const t = await repo.criar({ ...base, prazo: "2026-12-31", hora: "23:30", estMin: 90, prio: "alta", projeto: "demo" }, HOJE);
    expect(t).toMatchObject({ prazo: "2026-12-31", hora: "23:30", estMin: 90, est: "1h30", prio: "alta", projeto: "demo" });
    expect(await repo.listar(HOJE)).toEqual([t]);

    const [linha] = await db.$queryRaw<{ data: string; hora: string }[]>`SELECT data::text, hora::text FROM tarefas`;
    expect(linha).toEqual({ data: "2026-12-31", hora: "23:30:00" });
  });

  it("guarda cada mudança no histórico, inclusive depois de apagar", async () => {
    const t = await repo.criar({ ...base, prazo: "2026-12-18" }, HOJE);
    await repo.mover(t.id, "2026-12-19", "10:00", HOJE);
    await repo.concluir(t.id, HOJE);
    await repo.reabrir(t.id, HOJE);
    await repo.apagar(t.id);

    const mudancas = await db.mudanca.findMany({ where: { tarefaId: t.id }, orderBy: { id: "asc" } });
    expect(mudancas.map((m) => m.acao)).toEqual(["criar", "editar", "concluir", "reabrir", "apagar"]);
    expect(mudancas[1].antes).toMatchObject({ prazo: "2026-12-18", adiada: 0 });
    expect(mudancas[1].depois).toMatchObject({ prazo: "2026-12-19", hora: "10:00", adiada: 1 });
    expect(mudancas.every((m) => m.origem === "tela")).toBe(true);
    expect(await repo.listar(HOJE)).toEqual([]);
  });

  it("concluir grava o dia; reabrir apaga", async () => {
    const t = await repo.criar(base, HOJE);
    expect(await repo.concluir(t.id, HOJE)).toMatchObject({ status: "feita", feito: HOJE });
    expect(await repo.reabrir(t.id, HOJE)).toMatchObject({ status: "a_fazer", feito: undefined });
  });

  it("não lista concluídas de mais de 90 dias", async () => {
    const velha = await repo.criar(base, HOJE);
    await repo.concluir(velha.id, "2026-01-02");
    const recente = await repo.criar(base, HOJE);
    await repo.concluir(recente.id, "2026-12-01");
    const aberta = await repo.criar(base, HOJE);
    expect((await repo.listar(HOJE)).map((t) => t.id).sort()).toEqual([recente.id, aberta.id].sort());
  });

  it("id que não existe vira TarefaNaoEncontrada", async () => {
    await expect(repo.concluir("00000000-0000-7000-8000-000000000000", HOJE)).rejects.toThrow("não encontrada");
    await expect(repo.apagar("nem-e-uuid")).rejects.toThrow("não encontrada");
  });

  it("versão velha não grava nem deixa histórico; duas ao mesmo tempo, só uma passa", async () => {
    const lida = await repo.criar(base, HOJE);
    const tentativas = await Promise.allSettled([
      repo.alterar(lida.id, { texto: "A" }, HOJE, lida.versao),
      repo.alterar(lida.id, { texto: "B" }, HOJE, lida.versao),
    ]);
    expect(tentativas.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const [atual] = await repo.listar(HOJE);
    const erro = await repo.concluir(lida.id, HOJE, lida.versao).catch((e) => e);
    expect(erro).toBeInstanceOf(TarefaMudou);
    expect(erro.atual).toEqual(atual);
    expect(await db.mudanca.count()).toBe(2);
    expect(await repo.concluir(lida.id, HOJE, atual.versao)).toMatchObject({ feita: true });
  });

  it("mover sem hora mantém a gravada; null tira; versão velha não move", async () => {
    const lida = await repo.criar({ ...base, prazo: "2026-12-18", hora: "09:00" }, HOJE);
    const mudada = await repo.alterar(lida.id, { hora: "15:00" }, HOJE);
    await expect(repo.mover(lida.id, "2026-12-19", "10:00", HOJE, lida.versao)).rejects.toBeInstanceOf(TarefaMudou);
    expect(await repo.mover(lida.id, "2026-12-19", undefined, HOJE)).toMatchObject({ prazo: "2026-12-19", hora: "15:00" });
    const [atual] = await repo.listar(HOJE);
    expect(atual.versao).not.toBe(mudada.versao);
    expect(await repo.mover(lida.id, "2026-12-19", null, HOJE, atual.versao)).toMatchObject({ hora: undefined });
  });

  it("apagar com a versão velha não apaga", async () => {
    const lida = await repo.criar(base, HOJE);
    const atual = await repo.alterar(lida.id, { texto: "Mudou" }, HOJE);
    await expect(repo.apagar(lida.id, lida.versao)).rejects.toBeInstanceOf(TarefaMudou);
    expect(await repo.listar(HOJE)).toEqual([atual]);
    await repo.apagar(lida.id, atual.versao);
    expect(await repo.listar(HOJE)).toEqual([]);
  });

  it("tarefa importada fora dos limites pode ser adiada e concluída", async () => {
    const estado = { ...base, texto: "x".repeat(600), estMin: 1200, prazo: HOJE, adiada: 0 };
    await repo.importar([{ origem: "teste:1", estado, extras: {}, linha: 1, avisos: [] }]);
    const [t] = await repo.listar(HOJE);
    const adiada = await repo.alterar(t.id, { prazo: "2026-12-20" }, HOJE, t.versao);
    expect(adiada).toMatchObject({ prazo: "2026-12-20", estMin: 1200, adiada: 1 });
    expect(await repo.concluir(t.id, HOJE, adiada.versao)).toMatchObject({ feita: true });
  });

  it("o banco recusa horário sem dia, mesmo fora da tela", async () => {
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO tarefas (id, texto, hora, atualizada_em) VALUES (gen_random_uuid(), 'x', '10:00', now())",
      ),
    ).rejects.toThrow(/tarefas_hora_com_data/);
  });
});
