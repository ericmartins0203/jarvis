// Horas no Postgres. Quem impede duas sugestões iguais ou dois cronômetros é o
// banco (as restrições estão na migração). As conferências que olham outras
// linhas rodam com uma trava só das gravações de horas.

import type { Banco } from "@/lib/banco";
import { paraDate } from "../tarefas/repositorio-banco";
import { editada, jaLancado } from "./regras";
import {
  conferirEdicao,
  conferirLimite,
  conferirNova,
  conferirRepetido,
  conferirVersao,
  CronometroCorrendo,
  CronometroMudou,
  HoraNaoEncontrada,
  LancamentoMudou,
  semDecisao,
  type Agora,
  type RepositorioDeHoras,
} from "./repositorio";
import type { Ciencia, Cronometro, DadosHora, Decisao, Hora } from "./tipos";

type Linha = NonNullable<Awaited<ReturnType<Banco["hora"]["findUnique"]>>>;
type Transacao = Parameters<Parameters<Banco["$transaction"]>[0]>[0];

const TRAVA = 20261225;

function deLinha(l: Linha): Hora {
  return {
    id: l.id,
    data: l.data.toISOString().slice(0, 10),
    projeto: l.projeto,
    minutos: l.minutos,
    origem: l.origem,
    nota: l.nota ?? undefined,
    versao: l.atualizadaEm.toISOString(),
  };
}

const paraColunas = (d: DadosHora) => ({ data: paraDate(d.data), projeto: d.projeto, minutos: d.minutos, nota: d.nota ?? null });

export class HorasNoBanco implements RepositorioDeHoras {
  constructor(private readonly db: Banco) {}

  /** Uma gravação de horas por vez: o que a conferência leu ainda vale na hora de gravar. */
  private gravar<T>(fazer: (tx: Transacao) => Promise<T>): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${TRAVA}::bigint)`;
      return fazer(tx);
    });
  }

  async listar(de: string, ate: string): Promise<Hora[]> {
    const linhas = await this.db.hora.findMany({
      where: { data: { gte: paraDate(de), lte: paraDate(ate) } },
      orderBy: [{ data: "asc" }, { criadaEm: "asc" }, { id: "asc" }],
    });
    return linhas.map(deLinha);
  }

  async projetos(): Promise<string[]> {
    const linhas = await this.db.hora.findMany({ distinct: ["projeto"], select: { projeto: true }, orderBy: { projeto: "asc" } });
    return linhas.map((l) => l.projeto);
  }

  /** Tudo que já há nos dias dessas gravações. */
  private async dosDias(tx: Transacao, gravacoes: { data: string }[]): Promise<Hora[]> {
    const dias = [...new Set(gravacoes.map((g) => g.data))].map(paraDate);
    return (await tx.hora.findMany({ where: { data: { in: dias } } })).map(deLinha);
  }

  async decidir(decisoes: Decisao[], agora: Agora): Promise<number> {
    return this.gravar(async (tx) => {
      const horas = await this.dosDias(tx, decisoes);
      const c = await this.lerCronometro(tx);
      const novas = semDecisao(horas, decisoes);
      if (novas.some((d) => jaLancado(horas, c, d, agora.ms, agora.fuso) !== d.jaLancado)) throw new LancamentoMudou();
      const linhas = novas.map((d) => ({ data: d.data, projeto: d.projeto, minutos: d.gravar }));
      conferirLimite(horas, linhas);
      const { count } = await tx.hora.createMany({
        data: linhas.map((l) => ({ ...paraColunas(l), origem: "sugestao" as const })),
        skipDuplicates: true,
      });
      return count;
    });
  }

  async criar(id: string, dados: DadosHora, ciente: Ciencia | null): Promise<void> {
    await this.gravar(async (tx) => {
      const existente = await tx.hora.findUnique({ where: { id } });
      if (existente) return conferirRepetido(deLinha(existente), dados);
      const horas = await this.dosDias(tx, [dados]);
      conferirNova(horas, dados, ciente);
      conferirLimite(horas, [dados]);
      await tx.hora.create({ data: { id, ...paraColunas(dados), origem: "manual" } });
    });
  }

  private async ler(tx: Transacao, id: string, versao: string): Promise<Hora> {
    const linha = await tx.hora.findUnique({ where: { id } });
    if (!linha) throw new HoraNaoEncontrada();
    const h = deLinha(linha);
    conferirVersao(h, versao);
    return h;
  }

  async editar(id: string, dados: DadosHora, versao: string, ciente: Ciencia | null, agora: Agora): Promise<void> {
    await this.gravar(async (tx) => {
      const antes = await this.ler(tx, id, versao);
      const depois = editada(antes, dados);
      const horas = await this.dosDias(tx, [depois]);
      conferirEdicao(horas, await this.lerCronometro(tx), antes, depois, ciente, agora);
      conferirLimite(horas, [depois], antes);
      // Sempre maior que a anterior: duas gravações no mesmo milissegundo não repetem a versão.
      const atualizadaEm = new Date(Math.max(Date.now(), Date.parse(antes.versao) + 1));
      await tx.hora.update({ where: { id }, data: { ...paraColunas(depois), atualizadaEm } });
    });
  }

  async apagar(id: string, versao: string): Promise<void> {
    await this.gravar(async (tx) => {
      await this.ler(tx, id, versao);
      await tx.hora.delete({ where: { id } });
    });
  }

  private async lerCronometro(tx: Transacao | Banco): Promise<Cronometro | null> {
    const c = await tx.cronometro.findUnique({ where: { id: 1 } });
    return c && { projeto: c.projeto, inicio: c.inicio.toISOString() };
  }

  cronometro(): Promise<Cronometro | null> {
    return this.lerCronometro(this.db);
  }

  async comecar(projeto: string, inicio: Date): Promise<void> {
    const { count } = await this.db.cronometro.createMany({ data: { id: 1, projeto, inicio }, skipDuplicates: true });
    if (count === 0) throw new CronometroCorrendo();
  }

  async parar(inicio: string, linhas: DadosHora[]): Promise<void> {
    await this.gravar(async (tx) => {
      const { count } = await tx.cronometro.deleteMany({ where: { id: 1, inicio: new Date(inicio) } });
      if (count === 0) throw new CronometroMudou();
      if (linhas.length === 0) return;
      conferirLimite(await this.dosDias(tx, linhas), linhas);
      await tx.hora.createMany({ data: linhas.map((l) => ({ ...paraColunas(l), origem: "timer" as const })) });
    });
  }
}
