"use server";

// O que a tela de horas pode mudar. Cada ação valida de novo no servidor e
// confere o que a tela mostrava: se mudou no meio, avisa em vez de gravar outro número.

import { refresh } from "next/cache";
import { dataCurta, ehDataValida } from "@/lib/tarefas/datas";
import { fusoConfigurado, hoje } from "@/lib/tarefas/fonte";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { decidirSugestoes, pararCronometro, repositorioDeHoras } from "@/lib/horas/fonte";
import { erroDeProjeto, lerDuracao, lugar, MINUTOS_DO_DIA, validar, type Erros } from "@/lib/horas/regras";
import {
  CronometroCorrendo,
  CronometroMudou,
  DiaCheio,
  HoraMudou,
  HoraNaoEncontrada,
  LancamentoMudou,
  SomaEmDobro,
} from "@/lib/horas/repositorio";
import type { Ciencia, Decisao } from "@/lib/horas/tipos";

export type Resposta =
  | { ok: true; mensagem?: string }
  | {
      ok: false;
      erros?: Erros;
      mensagem?: string;
      /** Já há tempo de outra fonte nesse dia e projeto: mandar de novo com `ja` de ciência soma mesmo assim. */
      emDobro?: { ja: Ciencia; origem: "sugestao" | "lancamento" };
      /** O cronômetro correu tempo demais para gravar sem perguntar. */
      conferir?: number;
    };

const INVALIDO: Resposta = { ok: false, mensagem: "Pedido inválido." };
const MUDOU = "O registro ou as horas desse dia mudaram, e nada foi gravado. A tela foi atualizada: confira o número novo.";
const MAX_DECISOES = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function recusa(mensagem: string): Resposta {
  refresh();
  return { ok: false, mensagem };
}

function falha(erro: unknown): Resposta {
  if (erro instanceof SomaEmDobro) return { ok: false, emDobro: { ja: erro.ja, origem: erro.origem } };
  if (erro instanceof DiaCheio) {
    return { ok: false, mensagem: `${dataCurta(erro.data)} ficaria com ${formatarMinutos(erro.total)}, e um dia tem 24h. Nada foi gravado: diminua outro lançamento desse dia.` };
  }
  if (erro instanceof LancamentoMudou) return recusa(MUDOU);
  if (erro instanceof HoraNaoEncontrada) return recusa("Esse lançamento não existe mais. A tela foi atualizada.");
  if (erro instanceof HoraMudou) return recusa("Esse lançamento mudou enquanto você editava, e nada foi gravado. Feche e abra de novo para ver como ele está.");
  if (erro instanceof CronometroCorrendo) return recusa("Já há um cronômetro correndo. Pare o que está ligado antes de começar outro.");
  if (erro instanceof CronometroMudou) return recusa("Esse cronômetro já tinha sido parado. A tela foi atualizada.");
  console.error("[jarvis] falha ao gravar as horas:", (erro as { code?: string }).code ?? (erro as Error).name);
  return { ok: false, mensagem: "Não deu para gravar. Confira se o banco está no ar e tente de novo." };
}

const minutosValidos = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MINUTOS_DO_DIA;

function ehDecisao(d: unknown): d is Decisao {
  const x = d as Decisao | null;
  return (
    typeof x === "object" && x !== null &&
    typeof x.data === "string" && ehDataValida(x.data) &&
    typeof x.projeto === "string" && x.projeto !== "" &&
    minutosValidos(x.minutos) && minutosValidos(x.gravar) &&
    Number.isInteger(x.jaLancado) && x.jaLancado >= 0
  );
}

/** Confirma, corrige ou descarta (gravar 0). Todas ou nenhuma. */
export async function decidir(decisoes: Decisao[]): Promise<Resposta> {
  if (!Array.isArray(decisoes) || decisoes.length === 0 || decisoes.length > MAX_DECISOES || !decisoes.every(ehDecisao)) return INVALIDO;
  if (new Set(decisoes.map(lugar)).size !== decisoes.length) return INVALIDO;
  // Várias de uma vez, só as que não somam em dobro: essas o Eric decide uma a uma.
  if (decisoes.length > 1 && decisoes.some((d) => d.jaLancado > 0)) return INVALIDO;
  try {
    const gravadas = await decidirSugestoes(decisoes);
    if (gravadas === null) return recusa(MUDOU);
    refresh();
    if (gravadas === 0) return { ok: true, mensagem: "Já estava decidido em outra aba, e ficou como estava." };
    if (gravadas < decisoes.length) return { ok: true, mensagem: `${gravadas} gravadas. As outras já tinham sido decididas em outra aba e ficaram como estavam.` };
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}

const texto = (fd: FormData, campo: string) => {
  const v = fd.get(campo);
  return typeof v === "string" ? v : undefined;
};

/** Lançamento manual novo ou, com `versao`, a edição de um que existe. Os campos `ciente-*` são o aviso de tempo em dobro que a pessoa aceitou. */
export async function salvarHora(fd: FormData): Promise<Resposta> {
  const v = validar({ data: texto(fd, "data"), projeto: texto(fd, "projeto"), duracao: texto(fd, "duracao"), nota: texto(fd, "nota") }, hoje());
  if (!v.ok) return { ok: false, erros: v.erros };
  const id = texto(fd, "id") ?? "";
  const versao = texto(fd, "versao");
  if (!UUID.test(id)) return INVALIDO;
  // O repositório compara com o que está gravado: ciência de outro dia, projeto ou tempo não vale.
  const ciente: Ciencia = {
    data: texto(fd, "ciente-data") ?? "",
    projeto: texto(fd, "ciente-projeto") ?? "",
    minutos: Number(texto(fd, "ciente-minutos")),
  };
  try {
    const repo = repositorioDeHoras();
    if (versao) await repo.editar(id, v.dados, versao, ciente, { ms: Date.now(), fuso: fusoConfigurado() });
    else await repo.criar(id, v.dados, ciente);
    refresh();
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}

export async function apagarHora(id: string, versao: string): Promise<Resposta> {
  if (typeof id !== "string" || !UUID.test(id) || typeof versao !== "string") return INVALIDO;
  try {
    await repositorioDeHoras().apagar(id, versao);
    refresh();
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}

export async function comecar(projeto: string): Promise<Resposta> {
  if (typeof projeto !== "string") return INVALIDO;
  const p = erroDeProjeto(projeto);
  if (p.erro) return { ok: false, mensagem: p.erro };
  try {
    await repositorioDeHoras().comecar(p.nome, new Date());
    refresh();
    return { ok: true };
  } catch (erro) {
    return falha(erro);
  }
}

/** Para e grava. `duracao` só vem quando a pessoa conferiu o tempo. */
export async function parar(inicio: string, duracao?: string): Promise<Resposta> {
  if (typeof inicio !== "string" || Number.isNaN(Date.parse(inicio)) || (duracao !== undefined && typeof duracao !== "string")) return INVALIDO;
  const conferida = duracao === undefined ? undefined : lerDuracao(duracao);
  if (conferida && "erro" in conferida) return { ok: false, erros: { duracao: conferida.erro } };
  try {
    const p = await pararCronometro(inicio, conferida?.min);
    if (p.tipo === "conferir") return { ok: false, conferir: p.minutos };
    if (p.tipo === "relogio") {
      return { ok: false, mensagem: "O relógio do computador marca um horário anterior ao começo do cronômetro. Nada foi gravado e ele continua. Confira a hora e pare de novo." };
    }
    if (p.tipo === "invalida") return { ok: false, erros: { duracao: `Entre 1m e ${formatarMinutos(p.minutos)}, que é o que ele correu.` } };
    refresh();
    if (p.linhas.length === 0) return { ok: true, mensagem: "Menos de 1 minuto: nada foi gravado." };
    const total = formatarMinutos(p.linhas.reduce((s, l) => s + l.minutos, 0));
    return { ok: true, mensagem: `${total} em ${p.linhas[0].projeto}${p.linhas.length > 1 ? `, em ${p.linhas.length} dias` : ""}.` };
  } catch (erro) {
    const r = falha(erro);
    return erro instanceof DiaCheio && !r.ok ? { ...r, mensagem: `${r.mensagem} O cronômetro continua.` } : r;
  }
}

/** Tira o cronômetro sem gravar nada. */
export async function descartarCronometro(inicio: string): Promise<Resposta> {
  if (typeof inicio !== "string" || Number.isNaN(Date.parse(inicio))) return INVALIDO;
  try {
    await repositorioDeHoras().parar(new Date(inicio).toISOString(), []);
    refresh();
    return { ok: true, mensagem: "Cronômetro descartado. Nada foi gravado." };
  } catch (erro) {
    return falha(erro);
  }
}
