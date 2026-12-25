"use client";

import { useId, useRef, useState } from "react";
import type { Decisao, Hora, Registrado, Sugestao } from "@/lib/horas/tipos";
import { lerDuracaoDoDia, lugar } from "@/lib/horas/regras";
import { manterNoLugar } from "@/lib/horas/visao";
import { dataPorExtenso } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { decidir, type Resposta } from "./acoes";
import { Alternar, useFocoNoLugar } from "./duplo-clique";
import type { Executar } from "./quadro";

const discreto = "min-h-9 rounded-[4px] text-grafite hover:text-tinta disabled:opacity-60";
const contorno = "min-h-9 rounded-[4px] border border-linha hover:border-grafite disabled:opacity-60";
const cheio = "min-h-9 rounded-[4px] bg-tinta font-semibold text-fundo disabled:opacity-60";

/** `depois` muda a tela no mesmo passo em que os dados novos chegam. */
type Aplicar = (decisoes: Decisao[], depois: (r: Resposta) => void) => void;

interface Props {
  sugestoes: Sugestao[];
  decididas: Hora[];
  hojeAteAgora: Registrado[];
  ocupado: boolean;
  executar: Executar;
}

/**
 * O que o registro sugere: cada dia encerrado espera confirmar, corrigir ou descartar.
 * A linha decidida fica onde estava, com o resultado no lugar dos botões, até trocar
 * de semana ou recarregar: nada sobe para debaixo do cursor.
 */
export function Sugestoes({ sugestoes, decididas, hojeAteAgora, ocupado, executar }: Props) {
  const [lidas, setLidas] = useState(sugestoes);
  const [linhas, setLinhas] = useState(sugestoes);
  if (lidas !== sugestoes) {
    setLidas(sugestoes);
    setLinhas(manterNoLugar(linhas, sugestoes));
  }
  if (linhas.length === 0 && hojeAteAgora.length === 0) return null;

  const esperando = new Set(sugestoes.map(lugar));
  const gravadas = new Map(decididas.map((h) => [lugar(h), h]));
  // Um dia por vez, na ordem da tela: o que entrou depois ganha o próprio título, no fim.
  const grupos: Sugestao[][] = [];
  for (const s of linhas) {
    if (grupos.at(-1)?.[0].data === s.data) grupos.at(-1)!.push(s);
    else grupos.push([s]);
  }
  const aplicar: Aplicar = (decisoes, depois) => executar(() => decidir(decisoes), depois);

  return (
    <section className="max-w-[46rem]" aria-labelledby="sugestoes">
      <div className="flex items-baseline gap-3">
        <h2 id="sugestoes" className="text-[1.3125rem] font-bold tracking-[-0.01em]">
          Sugestões
        </h2>
        {linhas.length > 0 && (
          <span className="text-[0.9375rem] whitespace-nowrap text-grafite">
            {sugestoes.length === 0 ? "tudo decidido" : sugestoes.length === 1 ? "1 espera decisão" : `${sugestoes.length} esperam decisão`}
          </span>
        )}
      </div>

      {grupos.map((grupo) => (
        <div key={lugar(grupo[0])} className="mt-3">
          <h3 className="text-[0.875rem] text-grafite first-letter:uppercase">{dataPorExtenso(grupo[0].data)}</h3>
          <ul className="mt-1 divide-y divide-linha border-y border-linha">
            {grupo.map((s) => (
              <LinhaDeSugestao
                key={lugar(s)}
                s={s}
                resultado={esperando.has(lugar(s)) ? undefined : oQueFoiFeito(s, gravadas.get(lugar(s)))}
                ocupado={ocupado}
                aplicar={aplicar}
              />
            ))}
          </ul>
        </div>
      ))}

      <ConfirmarTodas sugestoes={sugestoes} gravadas={gravadas} ocupado={ocupado} aplicar={aplicar} />

      {hojeAteAgora.length > 0 && (
        <div className="mt-5">
          <h3 className="text-[0.875rem] text-grafite">Hoje, até agora (dá para confirmar amanhã)</h3>
          <ul className="mt-1 divide-y divide-linha border-y border-linha text-[0.9375rem]">
            {hojeAteAgora.map((t) => (
              <li key={t.projeto} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 wrap-anywhere">{t.projeto}</span>
                <span className="text-grafite tabular-nums">~{formatarMinutos(t.minutos)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function oQueFoiFeito(s: Sugestao, h: Hora | undefined): string {
  if (!h) return "Saiu do registro";
  if (h.minutos === 0) return "Descartada";
  return h.minutos === s.minutos ? "Confirmada" : `Corrigida para ${formatarMinutos(h.minutos)}`;
}

/** Botões, correção e resultado ocupam as mesmas três colunas: a linha não muda de tamanho nem de lugar. */
function LinhaDeSugestao({ s, resultado, ocupado, aplicar }: {
  s: Sugestao;
  /** Já decidida: o que aconteceu com ela. */
  resultado?: string;
  ocupado: boolean;
  aplicar: Aplicar;
}) {
  const [linha, focarNaLinha] = useFocoNoLugar<HTMLLIElement>();
  const campo = useRef<HTMLInputElement>(null);
  const [corrigindo, setCorrigindo] = useState(false);
  const [recusada, setRecusada] = useState(false);
  const [erro, setErro] = useState<string>();
  const id = useId();
  const nome = `${s.projeto}, ${dataPorExtenso(s.data)}`;

  const abrirCorrecao = (abrir: boolean) => {
    setCorrigindo(abrir);
    setErro(undefined);
  };
  const enviar = (gravar: number) =>
    aplicar([{ ...s, gravar }], (r) => {
      abrirCorrecao(false);
      setRecusada(!r.ok);
      focarNaLinha();
    });
  const corrigir = () => {
    const d = lerDuracaoDoDia(campo.current?.value ?? "");
    // O mesmo tempo não passa: seria um duplo clique ou dois Enter em Corrigir.
    if ("min" in d && d.min !== s.minutos) return enviar(d.min);
    setErro("erro" in d ? d.erro : "É o mesmo tempo. Mude, ou volte e confirme.");
    campo.current?.focus();
    campo.current?.select();
  };

  return (
    <li ref={linha} tabIndex={-1} data-sugestao className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-[0.9375rem]">
      <span className="min-w-0 flex-1 basis-[12rem] wrap-anywhere sm:pt-1.5">
        {s.projeto} <strong className="ml-1 whitespace-nowrap tabular-nums">~{formatarMinutos(s.minutos)}</strong>
        {s.jaLancado > 0 && (
          <span className={`block text-[0.8125rem] ${resultado ? "text-grafite" : "text-oxido"}`}>
            Já há {formatarMinutos(s.jaLancado)} de cronômetro ou lançadas à mão nesse dia e projeto. Confirmar soma as duas.
          </span>
        )}
      </span>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          corrigir();
        }}
        onKeyDown={(e) => {
          if (!corrigindo || e.key !== "Escape") return;
          abrirCorrecao(false);
          linha.current?.focus();
        }}
        className="grid w-full grid-cols-[6rem_5rem_5.5rem] items-center gap-1 text-[0.875rem] sm:w-auto"
      >
        {resultado ? (
          <span className="col-span-3 flex min-h-9 items-center text-grafite sm:justify-end">{resultado}</span>
        ) : recusada ? (
          // O número pode ter mudado: o segundo clique não confirma o novo. No lugar de Corrigir, que não grava.
          <button
            type="button"
            aria-label={`Rever ${nome}`}
            onClick={() => {
              setRecusada(false);
              linha.current?.focus();
            }}
            className={`${contorno} col-start-2`}
          >
            Rever
          </button>
        ) : (
          <>
            {corrigindo ? (
              <input
                ref={campo}
                aria-label={`Quanto tempo foi em ${nome}`}
                defaultValue={formatarMinutos(s.minutos)}
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                autoComplete="off"
                aria-invalid={Boolean(erro)}
                aria-describedby={erro ? `${id}-erro` : undefined}
                className="min-h-9 w-full rounded-[4px] border border-linha bg-superficie px-2"
              />
            ) : (
              <button type="button" disabled={ocupado} onClick={() => enviar(s.minutos)} aria-label={`Confirmar ${nome}`} className={`${contorno} font-semibold`}>
                Confirmar
              </button>
            )}
            <Alternar aberto={corrigindo} aoMudar={abrirCorrecao} disabled={ocupado} rotulo={`Corrigir ${nome}`} className={discreto}>
              Corrigir
            </Alternar>
            {corrigindo ? (
              <button key="gravar" type="submit" disabled={ocupado} className={cheio}>
                Gravar
              </button>
            ) : (
              <button key="descartar" type="button" disabled={ocupado} onClick={() => enviar(0)} aria-label={`Descartar ${nome}`} className={discreto}>
                Descartar
              </button>
            )}
            {erro && (
              <span id={`${id}-erro`} role="alert" className="col-span-3 text-[0.8125rem] text-oxido sm:text-right">
                {erro}
              </span>
            )}
          </>
        )}
      </form>
    </li>
  );
}

const somaDe = (lista: { minutos: number }[]) => formatarMinutos(lista.reduce((t, { minutos }) => t + minutos, 0));

/** Fica depois da lista: abrir, confirmar e mostrar o resultado não mexem no que está acima. */
function ConfirmarTodas({ sugestoes, gravadas, ocupado, aplicar }: {
  sugestoes: Sugestao[];
  /** O que já está decidido, por dia e projeto. */
  gravadas: Map<string, Hora>;
  ocupado: boolean;
  aplicar: Aplicar;
}) {
  const [caixa, focarNaCaixa] = useFocoNoLugar<HTMLDivElement>();
  const [aberto, setAberto] = useState(false);
  // Onde já há horas lançadas, confirmar soma em dobro: só uma a uma, com o aviso à vista.
  const livres = sugestoes.filter((s) => s.jaLancado === 0);
  const agora = { n: livres.length, total: somaDe(livres), deFora: sugestoes.length - livres.length, lugares: livres.map(lugar) };
  const [feito, setFeito] = useState<typeof agora>();
  const pronto = feito && agora.n < 2 ? feito : undefined;
  if (!pronto && agora.n < (aberto ? 1 : 2)) return null;

  const { n, total, deFora } = pronto ?? agora;
  // O resultado é o que está gravado, não o que se pediu: outra aba pode ter decidido antes, ou alguém desfeito depois.
  const confirmadas = (pronto?.lugares ?? []).flatMap((l) => gravadas.get(l) ?? []).filter((h) => h.minutos > 0);
  const confirmar = () =>
    aplicar(livres.map((s) => ({ ...s, gravar: s.minutos })), (r) => {
      // Recusado, a pergunta fecha: os números podem ter mudado, e o segundo clique não confirma os novos.
      setAberto(false);
      if (r.ok) setFeito(agora);
      focarNaCaixa();
    });
  return (
    <div ref={caixa} tabIndex={-1} className="relative mt-3 text-[0.875rem]">
      {/* Depois de confirmar, a pergunta continua ocupando o lugar dela, invisível. */}
      <div className={`flex flex-wrap items-start gap-x-4 gap-y-2 ${pronto ? "invisible" : ""}`}>
        <Alternar aberto={aberto || Boolean(pronto)} aoMudar={setAberto} disabled={ocupado} className={`${contorno} px-3`}>
          Confirmar todas
        </Alternar>
        {(aberto || pronto) && (
          <>
            <p role="status" className="pt-[0.4375rem]">
              Confirmar {n}, {total} no total?
              {deFora > 0 && ` ${deFora === 1 ? "Uma fica" : `${deFora} ficam`} de fora, por já ter horas no dia.`}
            </p>
            <button type="button" disabled={ocupado} onClick={confirmar} className={`${cheio} px-3`}>
              {n === 1 ? "Confirmar 1" : `Confirmar as ${n}`}
            </button>
          </>
        )}
      </div>
      {pronto && (
        <p className="absolute inset-x-0 top-0 flex min-h-9 items-center text-grafite">
          {confirmadas.length === 0
            ? "Nenhuma foi confirmada."
            : `${confirmadas.length === 1 ? "1 confirmada" : `${confirmadas.length} confirmadas`}, ${somaDe(confirmadas)} no total.`}
        </p>
      )}
    </div>
  );
}
