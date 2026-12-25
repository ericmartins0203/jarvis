// Tarefas no Postgres. Cada mudança grava a tarefa e uma linha em `mudancas`
// (o antes e o depois) na mesma transação.

import type { Banco } from "@/lib/banco";
import { somarDias } from "./datas";
import type { ParaImportar } from "./importacao";
import { alterada, aplicar, concluida, movida, paraTarefa, reaberta, type Estado } from "./regras";
import { conferirVersao, DIAS_DE_CONCLUIDAS, TarefaNaoEncontrada, type Repositorio } from "./repositorio";
import type { Alteracao, DadosTarefa, Tarefa } from "./tipos";

type Linha = NonNullable<Awaited<ReturnType<Banco["tarefa"]["findUnique"]>>>;
type Transacao = Parameters<Parameters<Banco["$transaction"]>[0]>[0];
type Acao = "criar" | "editar" | "concluir" | "reabrir" | "apagar" | "importar";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// O Postgres guarda `date` e `time` sem fuso; o driver entrega como Date em UTC.
// Por isso as conversões usam só a parte UTC: "2026-12-18" ↔ 2026-12-18T00:00Z.

export function paraDate(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`);
}

export function paraTime(hora: string): Date {
  return new Date(`1970-01-01T${hora}:00Z`);
}

function dia(d: Date | null): string | undefined {
  return d ? d.toISOString().slice(0, 10) : undefined;
}

function hora(d: Date | null): string | undefined {
  return d ? d.toISOString().slice(11, 16) : undefined;
}

export function deLinha(l: Linha): Tarefa {
  const estado: Estado = {
    texto: l.texto,
    status: l.status,
    prazo: dia(l.data),
    hora: hora(l.hora),
    estMin: l.estMin ?? undefined,
    prio: l.prio,
    projeto: l.projeto ?? undefined,
    adiada: l.adiada,
    feito: dia(l.feitaEm),
  };
  const extras = (l.extras && typeof l.extras === "object" ? l.extras : {}) as Record<string, string>;
  return { ...paraTarefa(l.id, l.criadaEm.getTime(), estado, extras), versao: l.atualizadaEm.toISOString() };
}

export function paraColunas(e: Estado) {
  return {
    texto: e.texto,
    status: e.status,
    data: e.prazo ? paraDate(e.prazo) : null,
    hora: e.prazo && e.hora ? paraTime(e.hora) : null,
    estMin: e.estMin ?? null,
    prio: e.prio,
    projeto: e.projeto ?? null,
    adiada: e.adiada,
    feitaEm: e.feito ? paraDate(e.feito) : null,
  };
}

/** O que vai para o histórico: os campos que importam, sem datas de sistema. */
function retrato(t: Tarefa) {
  const { texto, status, prazo, hora, estMin, prio, projeto, adiada, feito } = t;
  return JSON.parse(JSON.stringify({ texto, status, prazo, hora, estMin, prio, projeto, adiada, feito }));
}

export class RepositorioNoBanco implements Repositorio {
  /** `origem` vai para o histórico: "tela", "importador" ou "mcp". */
  constructor(
    private readonly db: Banco,
    private readonly origem = "tela",
  ) {}

  async listar(hoje: string): Promise<Tarefa[]> {
    const linhas = await this.db.tarefa.findMany({
      where: {
        OR: [
          { status: { not: "feita" } },
          { feitaEm: null },
          { feitaEm: { gte: paraDate(somarDias(hoje, -DIAS_DE_CONCLUIDAS)) } },
        ],
      },
      orderBy: { criadaEm: "asc" },
    });
    return linhas.map(deLinha);
  }

  private async registrar(tx: Transacao, tarefaId: string, acao: Acao, antes?: Tarefa, depois?: Tarefa) {
    // createMany não lê a linha de volta: o usuário do MCP só pode inserir aqui.
    await tx.mudanca.createMany({
      data: {
        tarefaId,
        acao,
        origem: this.origem,
        antes: antes ? retrato(antes) : undefined,
        depois: depois ? retrato(depois) : undefined,
      },
    });
  }

  async criar(dados: DadosTarefa, hoje: string): Promise<Tarefa> {
    return this.db.$transaction(async (tx) => {
      const linha = await tx.tarefa.create({ data: paraColunas(aplicar(undefined, dados, hoje)) });
      const t = deLinha(linha);
      await this.registrar(tx, t.id, "criar", undefined, t);
      return t;
    });
  }

  /** Lê uma tarefa e a trava até o fim da transação. */
  private async travar(tx: Transacao, id: string): Promise<Linha> {
    if (!UUID.test(id)) throw new TarefaNaoEncontrada(id);
    const travada = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM tarefas WHERE id = ${id}::uuid FOR UPDATE`;
    if (travada.length === 0) throw new TarefaNaoEncontrada(id);
    return (await tx.tarefa.findUniqueOrThrow({ where: { id } })) as Linha;
  }

  /** Lê com trava de linha, confere a versão, calcula o novo estado e grava, tudo na mesma transação. */
  private async mudar(id: string, acao: Acao, versao: string | undefined, calcular: (antes: Tarefa) => Estado): Promise<Tarefa> {
    return this.db.$transaction(async (tx) => {
      const lida = await this.travar(tx, id);
      const antes = deLinha(lida);
      conferirVersao(antes, versao);
      // Sempre maior que a anterior: duas gravações no mesmo milissegundo não repetem a versão.
      const atualizadaEm = new Date(Math.max(Date.now(), lida.atualizadaEm.getTime() + 1));
      const linha = await tx.tarefa.update({ where: { id }, data: { ...paraColunas(calcular(antes)), atualizadaEm } });
      const depois = deLinha(linha);
      await this.registrar(tx, id, acao, antes, depois);
      return depois;
    });
  }

  editar(id: string, dados: DadosTarefa, hoje: string, versao?: string) {
    return this.mudar(id, "editar", versao, (antes) => aplicar(antes, dados, hoje));
  }

  alterar(id: string, alteracao: Alteracao, hoje: string, versao?: string) {
    return this.mudar(id, "editar", versao, (antes) => alterada(antes, alteracao, hoje));
  }

  concluir(id: string, hoje: string, versao?: string) {
    return this.mudar(id, "concluir", versao, (antes) => concluida(antes, hoje));
  }

  reabrir(id: string, hoje: string, versao?: string) {
    return this.mudar(id, "reabrir", versao, (antes) => reaberta(antes, hoje));
  }

  mover(id: string, prazo: string | undefined, hora: string | null | undefined, hoje: string, versao?: string) {
    return this.mudar(id, "editar", versao, (antes) => movida(antes, prazo, hora, hoje));
  }

  /** Chaves de origem que já estão no banco (para o importador pular). */
  async origensExistentes(origens: string[]): Promise<Set<string>> {
    const linhas = await this.db.tarefa.findMany({ where: { origem: { in: origens } }, select: { origem: true } });
    return new Set(linhas.map((l) => l.origem!));
  }

  /**
   * Grava as tarefas do importador como vieram (com o "adiada" e o dia de
   * conclusão do arquivo), numa transação só. Pula as que já foram importadas.
   */
  async importar(itens: ParaImportar[]): Promise<number> {
    return this.db.$transaction(async (tx) => {
      let criadas = 0;
      for (const item of itens) {
        const existe = await tx.tarefa.findUnique({ where: { origem: item.origem }, select: { id: true } });
        if (existe) continue;
        const linha = await tx.tarefa.create({
          data: { ...paraColunas(item.estado), extras: item.extras, origem: item.origem },
        });
        const t = deLinha(linha);
        await this.registrar(tx, t.id, "importar", undefined, t);
        criadas++;
      }
      return criadas;
    });
  }

  async apagar(id: string, versao?: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const antes = deLinha(await this.travar(tx, id));
      conferirVersao(antes, versao);
      await tx.tarefa.delete({ where: { id } });
      await this.registrar(tx, id, "apagar", antes, undefined);
    });
  }
}
