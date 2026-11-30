import { dataPorExtenso, diaDaSemana, nomeCurtoDoDia } from "@/lib/tarefas/datas";
import { formatarMinutos, type Tarefa } from "@/lib/tarefas/parser";
import type { DiaDaFaixa } from "@/lib/tarefas/visao";

// A faixa do tempo: cada coluna é um dia, cada bloco é uma tarefa com prazo
// nele, e a altura do bloco é a estimativa. Tarefa sem estimativa aparece só
// com contorno, num tamanho nominal — dá para ver que existe, não quanto pesa.

const ALTURA = 112;
const SEM_EST_MIN = 20;

interface Props {
  hoje: string;
  atrasadas: { abertas: Tarefa[]; estMin: number };
  dias: DiaDaFaixa[];
  selecionado?: string;
  aoEscolher: (dia: string) => void;
}

function peso(t: Tarefa) {
  return t.estMin ?? SEM_EST_MIN;
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export function Faixa({ hoje, atrasadas, dias, selecionado, aoEscolher }: Props) {
  const cargas = [atrasadas.abertas, ...dias.map((d) => d.abertas)].map((l) =>
    l.reduce((s, t) => s + peso(t), 0),
  );
  const escala = Math.max(240, ...cargas);

  return (
    <div>
      <div
        role="group"
        aria-label="Prazos das atrasadas e dos próximos 14 dias"
        className="flex items-stretch gap-2 sm:gap-3"
      >
        {atrasadas.abertas.length > 0 && (
          <Coluna
            rotulo="atrasadas"
            numero={String(atrasadas.abertas.length)}
            descricao={`Atrasadas: ${plural(atrasadas.abertas.length, "tarefa", "tarefas")}`}
            tarefas={atrasadas.abertas}
            estMin={atrasadas.estMin}
            escala={escala}
            tom="oxido"
            selecionado={selecionado === "atrasadas"}
            aoEscolher={() => aoEscolher("atrasadas")}
            larga
          />
        )}
        <div className="grid flex-1 grid-cols-7 sm:grid-cols-14">
          {dias.map((d, i) => (
            <Coluna
              key={d.data}
              rotulo={nomeCurtoDoDia(d.data)}
              numero={d.data.slice(8)}
              descricao={`${i === 0 ? "Hoje, " : ""}${dataPorExtenso(d.data)}: ${plural(d.abertas.length, "tarefa", "tarefas")}`}
              tarefas={d.abertas}
              estMin={d.estMin}
              escala={escala}
              tom={d.data === hoje ? "hoje" : diaDaSemana(d.data) % 6 === 0 ? "fim" : "util"}
              inicioDeSemana={i > 0 && diaDaSemana(d.data) === 1}
              escondeNoCelular={i >= 7}
              selecionado={selecionado === d.data}
              aoEscolher={() => aoEscolher(d.data)}
              atraso={i * 18}
            />
          ))}
        </div>
      </div>
      <p className="mt-3 max-w-[62ch] text-[0.8125rem] leading-snug text-grafite">
        Cada bloco é uma tarefa; a altura é a estimativa, e o contorno vazio marca tarefa sem estimativa.
        Escolha um dia para ver só as tarefas dele.
      </p>
    </div>
  );
}

interface ColunaProps {
  rotulo: string;
  numero?: string;
  descricao: string;
  tarefas: Tarefa[];
  estMin: number;
  escala: number;
  tom: "hoje" | "util" | "fim" | "oxido";
  selecionado: boolean;
  aoEscolher: () => void;
  inicioDeSemana?: boolean;
  escondeNoCelular?: boolean;
  larga?: boolean;
  atraso?: number;
}

function Coluna({
  rotulo,
  numero,
  descricao,
  tarefas,
  estMin,
  escala,
  tom,
  selecionado,
  aoEscolher,
  inicioDeSemana,
  escondeNoCelular,
  larga,
  atraso = 0,
}: ColunaProps) {
  const hoje = tom === "hoje";
  const corBloco = tom === "oxido" ? "bg-oxido border-oxido" : "bg-tinta border-tinta";

  return (
    <button
      type="button"
      onClick={aoEscolher}
      aria-pressed={selecionado}
      aria-label={descricao}
      title={descricao}
      className={[
        "group relative flex-col text-left",
        escondeNoCelular ? "hidden sm:flex" : "flex",
        larga ? "w-16 sm:w-20" : "min-w-0",
        inicioDeSemana ? "sm:border-l sm:border-linha sm:pl-px" : "",
      ].join(" ")}
    >
      <span
        className={[
          "mx-[2px] flex flex-col-reverse gap-[2px] rounded-t-[4px] px-[3px] pt-[3px]",
          hoje ? "bg-sinal" : "group-hover:bg-superficie",
          selecionado ? "ring-2 ring-foco ring-inset" : "",
        ].join(" ")}
        style={{ height: ALTURA }}
      >
        {tarefas.map((t, i) => {
          const semEst = t.estMin === undefined;
          const h = Math.max(semEst ? 8 : 5, Math.round((peso(t) / escala) * (ALTURA - 8)));
          return (
            <span
              key={t.id}
              className={[
                "barra-cresce block w-full shrink-0 rounded-[2px] border",
                semEst ? `bg-transparent ${tom === "oxido" ? "border-oxido" : "border-tinta/70"} border-dashed` : corBloco,
                t.prio === "baixa" && !semEst ? "opacity-55" : "",
              ].join(" ")}
              style={{ height: h, animationDelay: `${atraso + i * 40}ms` }}
            />
          );
        })}
      </span>
      <span
        className={[
          "mx-[2px] flex flex-col items-center border-t-2 pt-1.5 pb-1 leading-none tabular-nums",
          hoje ? "border-sinal bg-sinal text-sinal-tinta rounded-b-[4px]" : tom === "oxido" ? "border-oxido text-oxido" : "border-tinta",
        ].join(" ")}
      >
        <span className={`text-[0.75rem] ${tom === "fim" ? "text-grafite" : ""} ${hoje ? "font-semibold" : ""}`}>
          {rotulo}
        </span>
        {numero && (
          <span className={`mt-1 text-[1.0625rem] font-bold ${tom === "fim" ? "text-grafite" : ""}`}>{numero}</span>
        )}
        <span className={`mt-1.5 h-3 text-[0.6875rem] ${hoje ? "" : "text-grafite"}`}>
          {estMin > 0 ? formatarMinutos(estMin) : ""}
        </span>
      </span>
    </button>
  );
}
