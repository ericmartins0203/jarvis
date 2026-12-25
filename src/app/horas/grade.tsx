import type { Celula, Semana } from "@/lib/horas/visao";
import { dataPorExtenso, nomeCurtoDoDia } from "@/lib/tarefas/datas";
import { formatarMinutos } from "@/lib/tarefas/parser";

/** Projetos × dias. Em negrito o que conta; com til, o que o registro sugere. */
export function Grade({ semana, hoje }: { semana: Semana; hoje: string }) {
  if (semana.linhas.length === 0) return <p className="border-y border-linha py-8 text-grafite">Nenhuma hora nesta semana.</p>;
  const temEstimativa = semana.sugestoes.length > 0 || semana.hojeAteAgora.length > 0;
  const deHoje = (dia: string) => (dia === hoje ? "bg-sinal/15" : "");
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[21.5rem] table-fixed border-y border-linha text-[0.6875rem] tabular-nums sm:text-[0.9375rem]">
          <caption className="sr-only">Horas por projeto e dia</caption>
          <thead>
            <tr className="border-b border-linha bg-superficie text-grafite">
              <th scope="col" className="w-[5.25rem] px-1 py-1.5 text-left font-normal sm:w-auto sm:px-2">Projeto</th>
              {semana.dias.map((d) => (
                <th key={d} scope="col" aria-label={dataPorExtenso(d)} className={`px-0.5 py-1.5 text-right font-normal sm:w-[4.75rem] sm:px-2 ${deHoje(d)}`}>
                  <span className={`block sm:inline ${d === hoje ? "text-tinta" : ""}`}>{nomeCurtoDoDia(d)}</span>{" "}
                  <span className={d === hoje ? "rounded-[3px] bg-sinal px-1 font-bold text-sinal-tinta" : ""}>{d.slice(8)}</span>
                </th>
              ))}
              <th scope="col" className="hidden w-[5.5rem] px-2 py-1.5 text-right font-normal sm:table-cell">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linha">
            {semana.linhas.map((l) => (
              <tr key={l.projeto} className="align-top">
                <th scope="row" className="px-1 py-2 text-left font-normal sm:px-2">
                  <span title={l.projeto} className="block truncate">{l.projeto}</span>
                  <span className="font-bold sm:hidden">{l.total > 0 && formatarMinutos(l.total)}</span>
                </th>
                {l.dias.map((c, i) => (
                  <td key={semana.dias[i]} className={`px-0.5 py-2 text-right sm:px-2 ${deHoje(semana.dias[i])}`}>
                    <Tempo {...c} />
                  </td>
                ))}
                <td className="hidden px-2 py-2 text-right font-bold sm:table-cell">{l.total > 0 && formatarMinutos(l.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-grafite/60 font-bold">
              <th scope="row" className="px-1 py-2 text-left sm:px-2">
                Total <span className="block sm:hidden">{semana.total > 0 && formatarMinutos(semana.total)}</span>
              </th>
              {semana.totalPorDia.map((min, i) => (
                <td key={semana.dias[i]} className={`px-0.5 py-2 text-right sm:px-2 ${deHoje(semana.dias[i])}`}>{min > 0 && formatarMinutos(min)}</td>
              ))}
              <td className="hidden px-2 py-2 text-right sm:table-cell">{semana.total > 0 ? formatarMinutos(semana.total) : "0h"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {temEstimativa && (
        <p className="mt-2 text-[0.8125rem] text-grafite">
          Com ~, o que o registro sugere: só entra no total depois de confirmado.
        </p>
      )}
    </>
  );
}

function Tempo({ confirmado, esperando, parcial }: Celula) {
  const estimado = esperando || parcial;
  return (
    <>
      {confirmado > 0 && <span className="block font-semibold">{formatarMinutos(confirmado)}</span>}
      {estimado > 0 && (
        <span className="block text-grafite">
          <span aria-hidden>~</span>
          {formatarMinutos(estimado)}
          <span className="sr-only">{esperando ? " esperando" : " até agora"}</span>
        </span>
      )}
    </>
  );
}
