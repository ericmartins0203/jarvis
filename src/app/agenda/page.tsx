import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { bancoConfigurado } from "@/lib/banco";
import { configGoogle, urlBase, urlDeRetorno } from "@/lib/agenda/config";
import { lerConexao } from "@/lib/agenda/conexao";
import { registrar } from "@/lib/agenda/leitor";
import { ESCOPO_FERIADOS } from "@/lib/agenda/oauth";
import { modoDemo } from "@/lib/tarefas/fonte";
import { conectarAgenda } from "./acoes";
import { Desconectar } from "./desconectar";

export const metadata: Metadata = { title: "Google Agenda", referrer: "no-referrer" };

const RESULTADOS: Record<string, { texto: string; erro?: boolean }> = {
  ok: { texto: "Conectado. Os compromissos já aparecem na Semana e no Mês." },
  negado: { texto: "Você não autorizou o acesso. Nada mudou.", erro: true },
  "sem-permissao": { texto: "Faltou marcar a permissão de ver os eventos das suas agendas. Tente de novo com ela marcada.", erro: true },
  invalido: { texto: "O pedido expirou ou não começou aqui. Clique em conectar de novo.", erro: true },
  falha: { texto: "Não deu para concluir a conexão com o Google. Nada mudou; tente de novo.", erro: true },
  desconectada: { texto: "Desconectado, aqui e no Google." },
  "sem-revogar": {
    texto: "Desconectado aqui, mas o Google não confirmou. Para garantir, remova o acesso em myaccount.google.com/permissions.",
    erro: true,
  },
  "falha-desconectar": { texto: "Não deu para desconectar. Confira se o banco está no ar.", erro: true },
};

export default async function PaginaAgenda({ searchParams }: { searchParams: Promise<{ r?: string | string[] }> }) {
  await connection();
  const { r } = await searchParams;
  const endereco = urlBase().origin;
  const resultado =
    r === "endereco"
      ? { texto: `Abra o JARVIS por ${endereco} para mexer na conexão: é para lá que o Google volta.`, erro: true }
      : typeof r === "string" && Object.hasOwn(RESULTADOS, r)
        ? RESULTADOS[r]
        : undefined;

  return (
    <main className="mx-auto max-w-[42rem] px-5 py-10 sm:py-16">
      <p className="text-[0.9375rem]">
        <Link href="/tarefas" className="text-grafite underline underline-offset-[3px] hover:text-tinta">
          Voltar às tarefas
        </Link>
      </p>
      <h1 className="mt-6 text-[2.25rem] leading-tight font-extrabold tracking-[-0.02em]">Google Agenda</h1>
      <p className="mt-3 text-[1.0625rem] leading-relaxed">
        Mostra os compromissos da sua agenda principal e os feriados do Brasil junto das tarefas. O JARVIS só lê: não cria,
        não muda e não apaga nada na agenda.
      </p>
      {resultado && (
        <p
          role={resultado.erro ? "alert" : "status"}
          className={`mt-6 rounded-[4px] border px-3 py-2 text-[0.9375rem] ${resultado.erro ? "border-oxido/60 text-oxido" : "border-linha bg-superficie"}`}
        >
          {resultado.texto}
        </p>
      )}
      <div className="mt-8 space-y-4 text-[1.0625rem] leading-relaxed">
        <Situacao />
      </div>
    </main>
  );
}

async function Situacao() {
  if (modoDemo()) return <p>Na demo, os compromissos são fictícios e nada é pedido ao Google.</p>;
  if (!configGoogle()) {
    return (
      <>
        <p>
          Faltam o <code>GOOGLE_CLIENT_ID</code> e o <code>GOOGLE_CLIENT_SECRET</code> no <code>.env</code>. O passo a passo
          está em <code>docs/google-agenda.md</code>.
        </p>
        <p>No Google Cloud, cadastre este endereço de retorno, exatamente assim:</p>
        <pre className="overflow-x-auto rounded-md bg-superficie p-4 text-sm">{urlDeRetorno()}</pre>
      </>
    );
  }
  if (!bancoConfigurado()) return <p>A conexão fica guardada no banco, e a DATABASE_URL não está definida.</p>;

  let conexao: Awaited<ReturnType<typeof lerConexao>>;
  try {
    conexao = await lerConexao();
  } catch (erro) {
    registrar(erro);
    return <p>Não deu para falar com o banco, que guarda a conexão. Confira se ele está no ar e se a migração rodou.</p>;
  }

  if (!conexao || conexao.expiradaEm) {
    return (
      <>
        <p>
          {conexao
            ? "O Google não aceita mais a conexão. Isso acontece se você removeu o acesso, trocou o segredo no .env ou o app está em modo de teste."
            : "Ainda não conectado."}
        </p>
        <form action={conectarAgenda}>
          <button type="submit" className="rounded-[4px] bg-tinta px-4 py-1.5 font-semibold text-fundo">
            {conexao ? "Reconectar o Google Agenda" : "Conectar o Google Agenda"}
          </button>
        </form>
        <p className="text-[0.875rem] text-grafite">
          Se o Google mostrar <code>redirect_uri_mismatch</code>, o endereço de retorno cadastrado lá precisa ser{" "}
          <code className="break-all">{urlDeRetorno()}</code>
        </p>
        {conexao && <Desconectar />}
      </>
    );
  }
  return (
    <>
      <p>Conectado{conexao.escopos.includes(ESCOPO_FERIADOS) ? "" : ", sem os feriados: essa permissão não foi marcada"}.</p>
      <Desconectar />
    </>
  );
}
