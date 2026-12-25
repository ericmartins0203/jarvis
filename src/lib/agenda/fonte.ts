import "server-only";

import { bancoConfigurado } from "@/lib/banco";
import { fusoConfigurado, hoje, modoDemo } from "@/lib/tarefas/fonte";
import { configGoogle } from "./config";
import { lerConexao, marcarExpirada } from "./conexao";
import { agendaDaDemo } from "./demo";
import { criarLeitor } from "./leitor";
import type { Intervalo, RespostaAgenda } from "./tipos";

// Um leitor por processo: o cache precisa ser o mesmo na rota, na página e
// nas ações, que o Next empacota separados.
const global = globalThis as { jarvisAgenda?: ReturnType<typeof criarLeitor> };

function leitor() {
  global.jarvisAgenda ??= criarLeitor({
    config: () => (bancoConfigurado() ? configGoogle() : null),
    fuso: fusoConfigurado,
    lerConexao: () => lerConexao(),
    marcarExpirada: (em) => marcarExpirada(em),
  });
  return global.jarvisAgenda;
}

/** Os eventos do intervalo. Nunca lança; a demo vem antes de tudo e não usa a rede. */
export async function carregarAgenda(i: Intervalo): Promise<RespostaAgenda> {
  return modoDemo() ? agendaDaDemo(hoje(), i) : leitor().carregar(i);
}

/** Ao conectar ou desconectar: joga fora eventos e token de acesso guardados. */
export function esquecerAgenda(): void {
  leitor().esquecer();
}
