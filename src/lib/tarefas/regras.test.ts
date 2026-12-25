import { describe, expect, it } from "vitest";
import { alterada, AlteracaoInvalida, aplicar, concluida, movida, paraTarefa, reaberta, validar } from "./regras";
import { TarefaMudou } from "./repositorio";
import { RepositorioEmMemoria } from "./repositorio-memoria";
import type { DadosTarefa } from "./tipos";

const HOJE = "2026-12-18";

const base: DadosTarefa = { texto: "Revisar o layout fictício", prio: "media", status: "a_fazer" };

describe("validar", () => {
  it("aceita só o texto e completa o resto", () => {
    expect(validar({ texto: "  Ligar   para o fornecedor fictício " })).toEqual({
      ok: true,
      dados: { texto: "Ligar para o fornecedor fictício", prio: "media", status: "a_fazer" },
    });
  });

  it("lê data, hora, estimativa e projeto", () => {
    const r = validar({ texto: "x", prazo: "2026-12-20", hora: "14:30", est: "1h30", prio: "alta", projeto: " demo " });
    expect(r).toEqual({
      ok: true,
      dados: { texto: "x", prazo: "2026-12-20", hora: "14:30", estMin: 90, prio: "alta", projeto: "demo", status: "a_fazer" },
    });
  });

  it("aceita a estimativa só em minutos", () => {
    expect(validar({ texto: "x", est: "45" })).toMatchObject({ ok: true, dados: { estMin: 45 } });
  });

  it("explica cada campo errado", () => {
    const r = validar({ texto: " ", prazo: "2026-02-30", hora: "25:00", est: "muito", prio: "urgente", status: "talvez" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(["est", "hora", "prazo", "prio", "status", "texto"]);
  });

  it("não aceita horário sem dia", () => {
    expect(validar({ texto: "x", hora: "09:00" })).toEqual({ ok: false, erros: { hora: "Escolha o dia antes do horário." } });
  });

  it("recusa estimativa zero ou maior que 12h", () => {
    expect(validar({ texto: "x", est: "0" }).ok).toBe(false);
    expect(validar({ texto: "x", est: "13h" }).ok).toBe(false);
  });
});

describe("aplicar", () => {
  const aberta = paraTarefa("a", 1, { ...base, prazo: "2026-12-18", adiada: 1 });

  it("empurrar o prazo para frente conta como adiar", () => {
    expect(aplicar(aberta, { ...base, prazo: "2026-12-19" }, HOJE).adiada).toBe(2);
  });

  it("trazer o prazo para antes, ou mudar só a hora, não conta", () => {
    expect(aplicar(aberta, { ...base, prazo: "2026-12-17" }, HOJE).adiada).toBe(1);
    expect(aplicar(aberta, { ...base, prazo: "2026-12-18", hora: "10:00" }, HOJE).adiada).toBe(1);
  });

  it("dar prazo a quem não tinha não conta", () => {
    const semPrazo = paraTarefa("b", 2, { ...base, adiada: 0 });
    expect(aplicar(semPrazo, { ...base, prazo: "2026-12-30" }, HOJE).adiada).toBe(0);
  });

  it("concluir marca hoje e não conta como adiar", () => {
    const e = concluida(aberta, HOJE);
    expect(e).toMatchObject({ status: "feita", feito: HOJE, adiada: 1 });
  });

  it("editar uma concluída mantém o dia em que foi concluída", () => {
    const feita = paraTarefa("c", 3, { ...base, status: "feita", feito: "2026-12-10", adiada: 0 });
    expect(aplicar(feita, { ...base, status: "feita", texto: "outro" }, HOJE).feito).toBe("2026-12-10");
  });

  it("reabrir tira o dia de conclusão", () => {
    const feita = paraTarefa("c", 3, { ...base, status: "feita", feito: "2026-12-10", adiada: 0 });
    expect(reaberta(feita, HOJE)).toMatchObject({ status: "a_fazer", feito: undefined });
  });

  it("tirar o dia tira o horário", () => {
    const comHora = paraTarefa("d", 4, { ...base, prazo: "2026-12-18", hora: "09:00", adiada: 0 });
    expect(movida(comHora, undefined, "09:00", HOJE).hora).toBeUndefined();
  });
});

describe("RepositorioEmMemoria", () => {
  it("cria, edita, conclui, reabre e apaga", async () => {
    const repo = new RepositorioEmMemoria();
    const t = await repo.criar({ ...base, prazo: "2026-12-18", estMin: 30 }, HOJE);
    expect(t).toMatchObject({ texto: base.texto, est: "30m", feita: false });

    const movida = await repo.mover(t.id, "2026-12-20", "15:00", HOJE);
    expect(movida).toMatchObject({ prazo: "2026-12-20", hora: "15:00", adiada: 1 });

    expect(await repo.concluir(t.id, HOJE)).toMatchObject({ feita: true, feito: HOJE });
    expect(await repo.reabrir(t.id, HOJE)).toMatchObject({ feita: false, feito: undefined });

    await repo.apagar(t.id);
    expect(await repo.listar(HOJE)).toEqual([]);
    await expect(repo.apagar(t.id)).rejects.toThrow("não encontrada");
  });

  it("não lista concluídas de mais de 90 dias", async () => {
    const velha = paraTarefa("v", 1, { ...base, status: "feita", feito: "2026-01-01", adiada: 0 });
    const recente = paraTarefa("r", 2, { ...base, status: "feita", feito: "2026-12-01", adiada: 0 });
    const repo = new RepositorioEmMemoria([velha, recente]);
    expect((await repo.listar(HOJE)).map((t) => t.id)).toEqual(["r"]);
  });
});

describe("alterada", () => {
  const t = paraTarefa("1", 1, aplicar(undefined, { ...base, prazo: "2026-12-10", hora: "09:00", estMin: 90, projeto: "demo" }, HOJE));

  it("muda só o que veio e null limpa", () => {
    expect(alterada(t, { texto: "Outro", est: null }, HOJE)).toMatchObject({
      texto: "Outro", prazo: "2026-12-10", hora: "09:00", estMin: undefined, projeto: "demo", adiada: 0,
    });
  });

  it("sem dia, some também o horário; horário novo sem dia é erro", () => {
    expect(alterada(t, { prazo: null }, HOJE)).toMatchObject({ prazo: undefined, hora: undefined });
    expect(() => alterada(t, { prazo: null, hora: "10:00" }, HOJE)).toThrow(AlteracaoInvalida);
  });

  it("prazo novo no passado é recusado; o atrasado pode ficar; para frente conta como adiar", () => {
    expect(() => alterada(t, { prazo: "2026-12-17" }, HOJE)).toThrow(AlteracaoInvalida);
    expect(alterada(t, { prazo: "2026-12-10", prio: "alta" }, HOJE)).toMatchObject({ prio: "alta", adiada: 0 });
    expect(alterada(t, { prazo: HOJE }, HOJE)).toMatchObject({ prazo: HOJE, adiada: 1 });
  });
});

describe("alterada, só o que mudou", () => {
  const importada = paraTarefa("1", 1, {
    texto: "x".repeat(600), prio: "media", status: "a_fazer", prazo: HOJE, estMin: 20 * 60, projeto: "p".repeat(80), adiada: 0,
  });

  it("tarefa importada fora dos limites pode ser adiada", () => {
    const depois = alterada(importada, { prazo: "2026-12-20" }, HOJE);
    expect(depois).toMatchObject({ prazo: "2026-12-20", estMin: 1200, adiada: 1, texto: importada.texto, projeto: importada.projeto });
    expect(() => alterada(importada, { est: "20h" }, HOJE)).toThrow(AlteracaoInvalida);
  });

  it("vazio não limpa: só null", () => {
    for (const campo of ["prazo", "hora", "est", "projeto"] as const) {
      for (const valor of ["", "  ", "\u200b"]) {
        expect(() => alterada(importada, { [campo]: valor }, HOJE), `${campo}: ${JSON.stringify(valor)}`).toThrow(AlteracaoInvalida);
      }
    }
    expect(alterada(importada, { projeto: null }, HOJE).projeto).toBeUndefined();
  });
});

describe("versão", () => {
  it("na memória, a versão velha não grava e leva o estado atual", async () => {
    const repo = new RepositorioEmMemoria();
    const lida = await repo.criar(base, HOJE);
    const atual = await repo.editar(lida.id, { ...base, texto: "Mudou" }, HOJE, lida.versao);
    const erro = await repo.concluir(lida.id, HOJE, lida.versao).catch((e) => e);
    expect(erro).toBeInstanceOf(TarefaMudou);
    expect(erro.atual).toEqual(atual);
    expect(await repo.concluir(lida.id, HOJE)).toMatchObject({ texto: "Mudou", feita: true });
  });
});
