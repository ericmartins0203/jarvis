// Importa o tarefas.md do vault para o banco.
//
//   npm run importar             # só mostra o que faria
//   npm run importar -- --gravar # grava
//
// Lê SECOND_BRAIN_PATH e DATABASE_URL do .env. Pode rodar mais de uma vez:
// linhas já importadas são puladas. O tarefas.md não é alterado.

import { banco } from "@/lib/banco";
import { caminhoDoArquivo, lerArquivo } from "@/lib/tarefas/arquivo";
import { formatarMinutos } from "@/lib/tarefas/parser";
import { paraImportar } from "@/lib/tarefas/importacao";
import { RepositorioNoBanco } from "@/lib/tarefas/repositorio-banco";

try {
  process.loadEnvFile();
} catch {
  // sem .env: usa o ambiente
}

async function principal() {
  const gravar = process.argv.includes("--gravar");
  const caminho = caminhoDoArquivo(process.env.SECOND_BRAIN_PATH);
  if (!caminho) throw new Error("Defina SECOND_BRAIN_PATH no .env (a pasta do vault).");
  if (!process.env.DATABASE_URL) throw new Error("Defina DATABASE_URL no .env.");

  const { tarefas } = await lerArquivo(caminho);
  const itens = tarefas.map(paraImportar);
  const db = banco();
  const repo = new RepositorioNoBanco(db, "importador");
  const existentes = await repo.origensExistentes(itens.map((i) => i.origem));
  const novos = itens.filter((i) => !existentes.has(i.origem));
  const abertas = novos.filter((i) => i.estado.status !== "feita");
  const estMin = abertas.reduce((s, i) => s + (i.estado.estMin ?? 0), 0);

  console.log(`Lido: ${caminho}`);
  console.log(`${tarefas.length} tarefas no arquivo; ${existentes.size} já importadas; ${novos.length} novas.`);
  console.log(`Das novas: ${abertas.length} abertas (${formatarMinutos(estMin)} estimadas), ${novos.length - abertas.length} concluídas.`);

  const comAviso = novos.filter((i) => i.avisos.length > 0);
  if (comAviso.length) {
    console.log(`\nCampos fora do formato (a tarefa entra sem eles):`);
    for (const i of comAviso) console.log(`  linha ${i.linha}: ${i.avisos.join("; ")}`);
  }

  if (!gravar) {
    console.log(`\nNada foi gravado. Para gravar: npm run importar -- --gravar`);
  } else if (novos.length === 0) {
    console.log("\nNada a gravar.");
  } else {
    const criadas = await repo.importar(novos);
    console.log(`\nGravadas ${criadas} tarefas.`);
  }
  await db.$disconnect();
}

principal().catch((erro) => {
  console.error(`Erro: ${erro instanceof Error ? erro.message : erro}`);
  process.exit(1);
});
