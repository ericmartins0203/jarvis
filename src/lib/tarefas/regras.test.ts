import { describe, expect, it } from "vitest";
import { aplicar, concluida, movida, paraTarefa, reaberta, validar } from "./regras";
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
