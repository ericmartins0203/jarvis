"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useState, useTransition } from "react";
import type { HorasDaSemana } from "@/lib/horas/fonte";
import { lugar } from "@/lib/horas/regras";
import type { EstadoDoRegistro, Hora } from "@/lib/horas/tipos";
import { dataCurta, diaMes, inicioDaSemana, somarDias } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { Navegacao } from "../tarefas/calendario";
import { useAtalhoNova } from "../tarefas/usar-atalho-nova";
import type { Resposta } from "./acoes";
import { PainelDoCronometro } from "./cronometro";
import { useBarrarRepetido } from "./duplo-clique";
import { EditorDeHora, type AlvoDeHora } from "./editor";
import { Grade } from "./grade";
import { Sugestoes } from "./sugestoes";

interface Props extends HorasDaSemana {
  hoje: string;
  fuso: string;
  demo: boolean;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const NOME_DA_ORIGEM = { sugestao: "do registro", timer: "cronômetro", manual: "lançada à mão" };

/** O pedido nem chegou (rede ou servidor fora): vira aviso, não erro de página. */
const semResposta = (): Resposta => ({ ok: false, mensagem: "O JARVIS não respondeu. Atualize a página e confira antes de tentar de novo." });

/** Roda uma ação do servidor e mostra o que ela respondeu. `depois` muda a tela no mesmo passo em que os dados novos chegam. */
export type Executar = (acao: () => Promise<Resposta>, depois?: (r: Resposta) => void) => Promise<Resposta>;

export function QuadroDeHoras({ segunda, semana, outras, cronometro, registro, projetos, hoje, fuso, demo }: Props) {
  const router = useRouter();
  const [alvo, setAlvo] = useState<AlvoDeHora | null>(null);
  const [aberturas, setAberturas] = useState(0);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();
  const [ocupado, iniciar] = useTransition();
  const barrarRepetido = useBarrarRepetido();

  const abrir = useCallback((a: AlvoDeHora) => {
    setAlvo(a);
    setAberturas((n) => n + 1);
  }, []);
  const lancar = () => abrir({ tipo: "nova", data: segunda === inicioDaSemana(hoje) ? hoje : somarDias(segunda, 4) });
  useAtalhoNova(lancar);

  const executar = useCallback<Executar>(
    (acao, depois) =>
      new Promise((resolver) =>
        iniciar(async () => {
          const r = await acao().catch(semResposta);
          startTransition(() => {
            setAviso(r.mensagem ? { texto: r.mensagem, erro: !r.ok } : undefined);
            depois?.(r);
          });
          resolver(r);
        }),
      ),
    [],
  );

  const atual = inicioDaSemana(hoje);
  const irPara = (s: string) => router.push(s >= atual ? "/horas" : `/horas?semana=${s}`, { scroll: false });
  const noRegistro = (h: Hora) => semana.registrado.find((r) => lugar(r) === lugar(h))?.minutos;

  return (
    <>
      <main className="mx-auto max-w-[68rem] px-4 pt-6 pb-20 sm:px-8 sm:pt-10">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link href="/" title="Página inicial" className="text-[0.9375rem] font-extrabold tracking-[0.02em]">
              JARVIS
            </Link>
            <nav aria-label="Páginas">
              <Link href="/tarefas" className="inline-flex min-h-10 items-center text-[0.9375rem] text-grafite hover:text-tinta">
                Tarefas
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {demo && (
              <p className="rounded-[3px] border border-grafite/50 px-2 py-0.5 text-[0.75rem] whitespace-nowrap text-grafite max-[24rem]:hidden">
                demo<span className="hidden sm:inline"> com horas fictícias</span>
              </p>
            )}
            <button
              type="button"
              onClick={lancar}
              title="Lançar horas à mão (atalho: n)"
              className="rounded-[4px] bg-tinta px-3.5 py-1.5 text-[0.9375rem] font-semibold whitespace-nowrap text-fundo"
            >
              Lançar horas
            </button>
          </div>
        </header>

        <h1 className="mt-8 text-[2.25rem] leading-[1.05] font-extrabold tracking-[-0.025em] sm:mt-12 sm:text-[3rem]">Horas</h1>
        <p className="mt-3 text-[1.0625rem] leading-snug">
          {semana.total ? `${formatarMinutos(semana.total)} ${segunda === atual ? "nesta semana" : "nessa semana"}.` : "Nenhuma hora confirmada."}
        </p>

        <PainelDoCronometro cronometro={cronometro} projetos={projetos} hoje={hoje} fuso={fuso} ocupado={ocupado} executar={executar} />

        {/* Preso à janela: no meio da página, empurraria as sugestões debaixo do cursor. */}
        {aviso && (
          <p
            role={aviso.erro ? "alert" : "status"}
            className={`fixed inset-x-4 top-3 z-20 mx-auto flex max-w-[34rem] items-center justify-between gap-4 rounded-[4px] border bg-superficie py-1 pr-1 pl-4 text-[0.9375rem] shadow-lg ${aviso.erro ? "border-oxido text-oxido" : "border-grafite/50"}`}
          >
            {aviso.texto}
            <button type="button" onClick={() => setAviso(undefined)} className="min-h-10 shrink-0 px-3 text-[0.8125rem] text-grafite hover:text-tinta">
              Fechar
            </button>
          </p>
        )}

        <section className="mt-10" aria-label="A semana">
          <Navegacao
            titulo={`${diaMes(semana.dias[0])} a ${diaMes(semana.dias[6])}`}
            nome="semana"
            atual={segunda === atual}
            semProxima={segunda === atual}
            aoMudar={(d) => irPara(d === 0 ? atual : somarDias(segunda, d * 7))}
          />
          {/* Antes da grade e dos avisos: o que está acima da lista não pode mudar de altura quando se decide. */}
          <div onClickCapture={barrarRepetido}>
            <Sugestoes
              key={segunda}
              sugestoes={semana.sugestoes}
              decididas={semana.decididas}
              hojeAteAgora={semana.hojeAteAgora}
              ocupado={ocupado}
              executar={executar}
            />
          </div>
          <AvisoDoRegistro {...registro} />
          {outras.length > 0 && (
            <p className="mt-6 text-[0.9375rem]">
              Também há sugestões esperando em{" "}
              {outras.map((o, i) => (
                <span key={o.semana}>
                  {i > 0 && (i === outras.length - 1 ? " e " : ", ")}
                  <Link href={o.semana === atual ? "/horas" : `/horas?semana=${o.semana}`} scroll={false} className="underline underline-offset-[3px] hover:text-grafite">
                    {diaMes(o.semana)} a {diaMes(somarDias(o.semana, 6))}
                  </Link>{" "}
                  ({o.sugestoes})
                </span>
              ))}
              .
            </p>
          )}
          <h2 className="mt-10 mb-3 text-[1.3125rem] font-bold tracking-[-0.01em]">Por projeto e dia</h2>
          <Grade semana={semana} hoje={hoje} />
        </section>

        <Lancamentos titulo="Lançamentos" horas={semana.lancamentos} aoAbrir={(hora) => abrir({ tipo: "editar", hora })} />
        {semana.descartadas.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer py-2 text-[0.9375rem] text-grafite hover:text-tinta">
              {plural(semana.descartadas.length, "sugestão descartada", "sugestões descartadas")}
            </summary>
            <Lancamentos horas={semana.descartadas} aoAbrir={(hora) => abrir({ tipo: "editar", hora })} />
          </details>
        )}

        <footer className="mt-12 max-w-[62ch] border-t border-linha pt-4 text-[0.8125rem] leading-relaxed text-grafite">
          {demo ? (
            <p>Demo: o registro e as horas são fictícios, e as mudanças ficam na memória do servidor, até ele reiniciar.</p>
          ) : (
            <p>
              As sugestões são uma estimativa, tirada do registro do Claude Code neste computador. Só o que você confirma vai para o
              banco. Projetos tocados ao mesmo tempo contam cada um o seu.
            </p>
          )}
          {registro.ilegiveis > 0 && <p className="mt-1">{plural(registro.ilegiveis, "linha ilegível foi pulada", "linhas ilegíveis foram puladas")} no registro.</p>}
        </footer>
      </main>
      {alvo && (
        <EditorDeHora
          key={aberturas}
          alvo={alvo}
          noRegistro={alvo.tipo === "editar" ? noRegistro(alvo.hora) : undefined}
          hoje={hoje}
          projetos={projetos}
          aoFechar={() => setAlvo(null)}
        />
      )}
    </>
  );
}

function AvisoDoRegistro({ estado }: { estado: EstadoDoRegistro }) {
  if (estado === "ligado") return null;
  const texto = {
    desligado: "Sem sugestões: o registro de atividade não está ligado ao app.",
    "sem-pasta": "Sem sugestões: a pasta do registro (JARVIS_ATIVIDADE) não existe. O hook já gravou alguma coisa?",
    "sem-permissao": "Sem sugestões: o app não tem permissão para ler a pasta do registro.",
    erro: "Sem sugestões: não deu para ler o registro de atividade.",
  }[estado];
  return (
    <p className={`mt-6 text-[0.9375rem] ${estado === "desligado" ? "text-grafite" : "text-oxido"}`}>
      {texto} O passo a passo está em <code>docs/horas.md</code>.
    </p>
  );
}

function Lancamentos({ titulo, horas, aoAbrir }: { titulo?: string; horas: Hora[]; aoAbrir: (h: Hora) => void }) {
  if (horas.length === 0) return null;
  return (
    <section className={titulo ? "mt-10" : ""} aria-label={titulo ?? "Sugestões descartadas"}>
      {titulo && <h2 className="text-[1.3125rem] font-bold tracking-[-0.01em]">{titulo}</h2>}
      <ul className="mt-2 max-w-[46rem] divide-y divide-linha border-y border-linha">
        {horas.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              onClick={() => aoAbrir(h)}
              className="grid min-h-11 w-full grid-cols-[5rem_1fr_auto] items-baseline gap-x-3 py-2 text-left text-[0.9375rem] hover:bg-superficie"
            >
              <span className="text-grafite tabular-nums">{dataCurta(h.data)}</span>
              <span className="min-w-0 wrap-anywhere">
                {h.projeto}{" "}
                <span className="block text-[0.8125rem] text-grafite sm:ml-2 sm:inline">{[NOME_DA_ORIGEM[h.origem], h.nota].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="font-semibold tabular-nums">{h.minutos ? formatarMinutos(h.minutos) : "descartada"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
