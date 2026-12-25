// O processo que o Claude inicia no notebook. Fala o protocolo por stdin e
// stdout e termina quando o Claude fecha a entrada. Guia: docs/mcp.md

import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { banco, bancoConfigurado } from "@/lib/banco";
import { hoje } from "@/lib/tarefas/fuso";
import { RepositorioNoBanco } from "@/lib/tarefas/repositorio-banco";
import { registrarEmStderr } from "./registro";
import { criarServidor } from "./servidor";

// O stdout é só do protocolo: um console.log de qualquer biblioteca vai para o stderr.
console.log = console.info = console.debug = console.error;

const PRAZO_PARA_SAIR_MS = 5_000;

if (!bancoConfigurado()) {
  console.error("[jarvis-mcp] DATABASE_URL não está definida. Veja docs/mcp.md.");
  process.exit(1);
}

const db = banco();
const repo = new RepositorioNoBanco(db, "mcp");
serveStdio(() => criarServidor({ repo, hoje, registrar: registrarEmStderr }));

let saindo = false;
function sair() {
  if (saindo) return;
  saindo = true;
  // Espera a transação em curso, mas não para sempre.
  setTimeout(() => process.exit(0), PRAZO_PARA_SAIR_MS).unref();
  db.$disconnect().finally(() => process.exit(0));
}
process.stdin.on("end", sair).on("close", sair);
process.stdout.on("error", sair);
process.on("SIGTERM", sair).on("SIGINT", sair);
