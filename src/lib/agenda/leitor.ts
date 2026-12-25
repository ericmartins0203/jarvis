// Lê a agenda: conexão → token de acesso → eventos, com cache em memória.
// Nunca lança: qualquer falha vira um estado, e as tarefas seguem normais.
// As dependências entram por parâmetro para os testes; o app usa fonte.ts.

import { decifrar } from "./cifra";
import type { ConfigGoogle } from "./config";
import type { Conexao } from "./conexao";
import { converterEvento, converterFeriados, noIntervalo } from "./converter";
import { AGENDA_DE_FERIADOS, AGENDA_PRINCIPAL, listarEventos } from "./google";
import { ErroGoogle, ESCOPO_FERIADOS, renovar, type Buscar } from "./oauth";
import type { EstadoAgenda, Feriado, Intervalo, RespostaAgenda } from "./tipos";

const EVENTOS_MS = 2 * 60_000;
const FERIADOS_MS = 24 * 3_600_000;
/** Com o Google fora do ar, até quando os últimos dados ainda valem a pena. */
const ANTIGO_MS = 24 * 3_600_000;
const PRAZO_TOTAL_MS = 10_000;
/** Feriado lento não segura os compromissos. */
const PRAZO_FERIADOS_MS = 2_000;
const MAX_INTERVALOS = 12;

export interface Dependencias {
  config: () => ConfigGoogle | null;
  fuso: () => string;
  lerConexao: () => Promise<Conexao | null>;
  marcarExpirada: (conectadaEm: Date) => Promise<void>;
  buscar?: Buscar;
  agora?: () => number;
}

interface Guardado<T> {
  em: number;
  valor: T;
}

class Expirou extends Error {}

function vazia(estado: EstadoAgenda): RespostaAgenda {
  return { estado, eventos: [], feriados: [], desatualizada: false, incompleta: false };
}

/** Guarda no máximo MAX_INTERVALOS, descartando o mais antigo. */
function guardar<T>(mapa: Map<string, Guardado<T>>, chave: string, g: Guardado<T>) {
  mapa.delete(chave);
  mapa.set(chave, g);
  if (mapa.size > MAX_INTERVALOS) mapa.delete(mapa.keys().next().value!);
}

export function criarLeitor(dep: Dependencias) {
  const buscar: Buscar = dep.buscar ?? ((...a) => fetch(...a));
  const agora = dep.agora ?? Date.now;
  let eventos = new Map<string, Guardado<RespostaAgenda>>();
  let feriados = new Map<string, Guardado<Feriado[]>>();
  let emVoo = new Map<string, Promise<RespostaAgenda>>();
  let acesso: { de: number; accessToken: string; expiraEm: number } | null = null;
  // Muda ao conectar e desconectar: o que estava em voo não volta para o cache.
  let geracao = 0;

  async function tokenDeAcesso(c: Conexao, config: ConfigGoogle, minhaGeracao: number): Promise<string> {
    const de = c.conectadaEm.getTime();
    if (acesso?.de === de && acesso.expiraEm > agora()) return acesso.accessToken;
    let refreshToken: string;
    try {
      refreshToken = decifrar(c.tokenCifrado, config.clientSecret);
    } catch {
      throw new Expirou();
    }
    try {
      const t = await renovar({ ...config, refreshToken }, buscar);
      if (minhaGeracao === geracao) acesso = { de, ...t };
      return t.accessToken;
    } catch (erro) {
      if (erro instanceof ErroGoogle && erro.codigo === "invalid_grant") throw new Expirou();
      throw erro;
    }
  }

  async function lerFeriados(accessToken: string, i: Intervalo, prazo: AbortSignal, minhaGeracao: number): Promise<Feriado[]> {
    const chave = `${i.de}/${i.ate}`;
    const tem = feriados.get(chave);
    if (tem && agora() - tem.em < FERIADOS_MS) return tem.valor;
    try {
      const { itens } = await listarEventos({ accessToken, calendarId: AGENDA_DE_FERIADOS, ...i, prazo: AbortSignal.any([prazo, AbortSignal.timeout(PRAZO_FERIADOS_MS)]), buscar });
      const valor = converterFeriados(itens).filter((f) => f.data >= i.de && f.data <= i.ate);
      if (minhaGeracao === geracao) guardar(feriados, chave, { em: agora(), valor });
      return valor;
    } catch (erro) {
      // Feriado é enfeite: sem ele, os eventos aparecem do mesmo jeito.
      registrar(erro);
      return tem?.valor ?? [];
    }
  }

  async function consultar(c: Conexao, config: ConfigGoogle, i: Intervalo, minhaGeracao: number): Promise<RespostaAgenda> {
    const prazo = AbortSignal.timeout(PRAZO_TOTAL_MS);
    const ler = async () => {
      const accessToken = await tokenDeAcesso(c, config, minhaGeracao);
      const [principal, dias] = await Promise.all([
        listarEventos({ accessToken, calendarId: AGENDA_PRINCIPAL, ...i, prazo, buscar }),
        c.escopos.includes(ESCOPO_FERIADOS) ? lerFeriados(accessToken, i, prazo, minhaGeracao) : [],
      ]);
      return { principal, dias };
    };
    let lido: Awaited<ReturnType<typeof ler>>;
    try {
      lido = await ler();
    } catch (erro) {
      // Token de acesso recusado antes da hora: pede outro, uma vez.
      if (!(erro instanceof ErroGoogle && erro.etapa === "eventos" && erro.status === 401)) throw erro;
      acesso = null;
      lido = await ler();
    }
    const fuso = dep.fuso();
    return {
      estado: "conectada",
      eventos: noIntervalo(
        lido.principal.itens.flatMap((b) => converterEvento(b, fuso) ?? []),
        i,
      ),
      feriados: lido.dias,
      atualizadoEm: new Date(agora()).toISOString(),
      desatualizada: false,
      incompleta: lido.principal.incompleta,
    };
  }

  async function carregar(i: Intervalo): Promise<RespostaAgenda> {
    const config = dep.config();
    if (!config) return vazia("nao-configurada");
    const chave = `${i.de}/${i.ate}`;
    try {
      const minhaGeracao = geracao;
      const c = await dep.lerConexao();
      // Conectou ou desconectou durante a leitura: esta conexão pode ser a antiga.
      if (minhaGeracao !== geracao) return await carregar(i);
      if (!c) return vazia("desconectada");
      if (c.expiradaEm) return vazia("expirada");

      const tem = eventos.get(chave);
      if (tem && agora() - tem.em < EVENTOS_MS) return tem.valor;

      const voando = emVoo;
      let pedido = voando.get(chave);
      if (!pedido) {
        pedido = consultar(c, config, i, minhaGeracao)
          .then((valor) => {
            if (minhaGeracao === geracao) guardar(eventos, chave, { em: agora(), valor });
            return valor;
          })
          .finally(() => voando.delete(chave));
        voando.set(chave, pedido);
      }
      try {
        const valor = await pedido;
        // Desconectou enquanto o Google respondia: os eventos não valem mais.
        return minhaGeracao === geracao ? valor : vazia("desconectada");
      } catch (erro) {
        if (erro instanceof Expirou) {
          await dep.marcarExpirada(c.conectadaEm);
          return vazia("expirada");
        }
        registrar(erro);
        if (minhaGeracao === geracao && tem && agora() - tem.em < ANTIGO_MS) return { ...tem.valor, desatualizada: true };
        return vazia("indisponivel");
      }
    } catch (erro) {
      registrar(erro);
      return vazia("indisponivel");
    }
  }

  function esquecer() {
    geracao++;
    eventos = new Map();
    feriados = new Map();
    emVoo = new Map();
    acesso = null;
  }

  return { carregar, esquecer };
}

/** Uma linha sem token, URL ou evento: ErroGoogle já vem limpo; do resto, só o tipo. */
export function registrar(erro: unknown) {
  const e = erro as { name?: string; code?: string };
  console.error("[jarvis] agenda:", erro instanceof ErroGoogle ? erro.message : [e?.name, e?.code].filter(Boolean).join(" ") || "erro");
}
