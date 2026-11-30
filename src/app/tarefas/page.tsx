import os from "node:os";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarTarefas, type Fonte } from "@/lib/tarefas/fonte";
import { AtualizarAoFocar } from "@/components/atualizar-ao-focar";
import { Quadro } from "./quadro";

export const metadata: Metadata = { title: "Tarefas" };

/** Mostra "~/code/vault/tarefas.md" em vez do caminho inteiro. */
function caminhoCurto(caminho: string): string {
  const home = os.homedir();
  return caminho.startsWith(home) ? `~${caminho.slice(home.length)}` : caminho;
}

export default async function PaginaTarefas() {
  // Lê o arquivo a cada visita: ele muda quando a skill commita ou você dá pull.
  await connection();
  const fonte = await carregarTarefas();

  if (!fonte.ok) return <SemArquivo fonte={fonte} />;

  return (
    <>
      <AtualizarAoFocar />
      <Suspense>
        <Quadro
          tarefas={fonte.arquivo.tarefas}
          hoje={fonte.hoje}
          atualizado={fonte.arquivo.atualizado}
          modificadoEm={fonte.modificadoEm}
          fuso={fonte.fuso}
          caminho={fonte.modo === "demo" ? "fixtures/demo/tarefas.md" : caminhoCurto(fonte.caminho)}
          demo={fonte.modo === "demo"}
        />
      </Suspense>
    </>
  );
}

function SemArquivo({ fonte }: { fonte: Extract<Fonte, { ok: false }> }) {
  const titulo = {
    "sem-caminho": "Diga onde está o second brain",
    "nao-encontrado": "O tarefas.md não está nesse caminho",
    "erro-leitura": "Não deu para ler o tarefas.md",
  }[fonte.motivo];

  return (
    <main className="mx-auto max-w-[42rem] px-5 py-16">
      <p className="text-sm font-semibold">JARVIS</p>
      <h1 className="mt-6 text-[2.25rem] leading-tight font-extrabold tracking-[-0.02em]">{titulo}</h1>

      {fonte.motivo === "sem-caminho" ? (
        <div className="mt-6 space-y-4 text-[1.0625rem] leading-relaxed">
          <p>
            O app lê as tarefas do clone local do second brain. Crie o <code>.env.local</code> na
            raiz deste projeto com o caminho da pasta e reinicie o servidor:
          </p>
          <pre className="overflow-x-auto rounded-md bg-superficie p-4 text-sm">
            SECOND_BRAIN_PATH=~/code/second-brain
          </pre>
          <p>
            Para ver o app com tarefas fictícias, rode <code>npm run demo</code>.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4 text-[1.0625rem] leading-relaxed">
          <p>
            Procurei em <code className="break-all">{fonte.caminho}</code>
            {fonte.detalhe ? ` e recebi ${fonte.detalhe}.` : "."}
          </p>
          <p>
            Confira o <code>SECOND_BRAIN_PATH</code> no <code>.env.local</code>: ele aponta para a
            pasta do vault (onde fica o <code>tarefas.md</code>) ou para o próprio arquivo.
            {fonte.motivo === "nao-encontrado" && " Se o vault ainda não foi clonado, rode git clone antes."}
          </p>
        </div>
      )}
    </main>
  );
}
