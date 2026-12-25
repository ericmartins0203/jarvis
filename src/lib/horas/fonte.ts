import "server-only";

import { bancoConfigurado, banco } from "@/lib/banco";
import { inicioDaSemana, somarDias } from "../tarefas/datas";
import { fusoConfigurado, hoje, modoDemo } from "../tarefas/fonte";
import { DemoDeHoras } from "./demo";
import { confereComRegistro, parada } from "./regras";
import { lerRegistro, type Registro } from "./registro";
import { CronometroMudou, type RepositorioDeHoras } from "./repositorio";
import { HorasNoBanco } from "./repositorio-banco";
import type { Cronometro, Decisao, EstadoDoRegistro } from "./tipos";
import {
  montarSemana,
  resumirHoras,
  semanasAcompanhadas,
  semanasEsperando,
  type ResumoDeHoras,
  type Semana,
  type SemanaEsperando,
  type Situacao,
} from "./visao";

// Junta as duas fontes: as horas (banco, ou a memória da demo) e o registro de
// atividade (arquivo, ou o fictício da demo).

const global = globalThis as { jarvisDemoDeHoras?: DemoDeHoras };

function demo(): DemoDeHoras {
  return (global.jarvisDemoDeHoras ??= new DemoDeHoras(hoje(), Date.now(), fusoConfigurado()));
}

export function repositorioDeHoras(): RepositorioDeHoras {
  return modoDemo() ? demo().repositorio : new HorasNoBanco(banco());
}

function registro(segundas: string[], agora: number): Promise<Registro> {
  if (modoDemo()) return Promise.resolve(demo().registro(segundas, agora));
  return lerRegistro(process.env.JARVIS_ATIVIDADE, segundas, agora, fusoConfigurado());
}

async function situacao(segundas: string[]): Promise<{ situacao: Situacao; registro: Registro }> {
  const agora = Date.now();
  const repo = repositorioDeHoras();
  const ordenadas = [...new Set(segundas)].sort();
  const [lido, horas, cronometro] = await Promise.all([
    registro(ordenadas, agora),
    repo.listar(ordenadas[0], somarDias(ordenadas.at(-1)!, 6)),
    repo.cronometro(),
  ]);
  return { registro: lido, situacao: { horas, tempos: lido.tempos, cronometro, hoje: hoje(), agora, fuso: fusoConfigurado() } };
}

export interface HorasDaSemana {
  segunda: string;
  semana: Semana;
  /** As outras semanas com sugestão sem decisão. */
  outras: SemanaEsperando[];
  cronometro: Cronometro | null;
  registro: { estado: EstadoDoRegistro; ilegiveis: number };
  projetos: string[];
}

export async function carregarHoras(segunda: string): Promise<HorasDaSemana> {
  const acompanhadas = semanasAcompanhadas(hoje());
  const [{ situacao: s, registro: lido }, projetos] = await Promise.all([
    situacao([segunda, ...acompanhadas]),
    repositorioDeHoras().projetos(),
  ]);
  return {
    segunda,
    semana: montarSemana(segunda, s),
    outras: semanasEsperando(s).filter((e) => e.semana !== segunda),
    cronometro: s.cronometro,
    registro: { estado: lido.estado, ilegiveis: lido.ilegiveis },
    projetos: [...new Set([...projetos, ...s.tempos.map((t) => t.projeto)])],
  };
}

/** Para a home. null = sem painel: nem registro, nem horas (ou não deu para ler, e a home segue sem ele). */
export async function horasDaHome(): Promise<ResumoDeHoras | null> {
  if (!modoDemo() && !bancoConfigurado()) return null;
  try {
    const { situacao: s, registro: lido } = await situacao(semanasAcompanhadas(hoje()));
    if (lido.estado === "desligado" && s.horas.length === 0 && !s.cronometro) return null;
    return resumirHoras(s, !["ligado", "desligado"].includes(lido.estado));
  } catch (erro) {
    console.error("[jarvis] não deu para ler as horas:", (erro as { code?: string }).code ?? "erro no banco");
    return null;
  }
}

/** Grava as decisões se o registro ainda disser o que a tela mostrava. null = mudou, nada foi gravado. */
export async function decidirSugestoes(decisoes: Decisao[]): Promise<number | null> {
  const agora = Date.now();
  const lido = await registro([...new Set(decisoes.map((d) => inicioDaSemana(d.data)))], agora);
  if (!confereComRegistro(decisoes, lido.tempos, hoje())) return null;
  return repositorioDeHoras().decidir(decisoes, { ms: agora, fuso: fusoConfigurado() });
}

/** Para o cronômetro que começou em `inicio` e grava. Devolve o que gravou ou por que não gravou. */
export async function pararCronometro(inicio: string, corrigido?: number) {
  const repo = repositorioDeHoras();
  const c = await repo.cronometro();
  if (!c || c.inicio !== inicio) throw new CronometroMudou();
  const p = parada(c, Date.now(), fusoConfigurado(), corrigido);
  if (p.tipo === "gravar") await repo.parar(inicio, p.linhas);
  return p;
}
