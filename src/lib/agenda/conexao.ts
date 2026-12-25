// A conexão gravada no banco: uma linha só, com o token já cifrado.

import { banco, type Banco } from "@/lib/banco";

export interface Conexao {
  tokenCifrado: string;
  escopos: string[];
  conectadaEm: Date;
  expiradaEm: Date | null;
}

export async function lerConexao(db: Banco = banco()): Promise<Conexao | null> {
  return db.conexaoGoogle.findUnique({ where: { id: 1 } });
}

export async function salvarConexao(tokenCifrado: string, escopos: string[], db: Banco = banco()): Promise<void> {
  const dados = { tokenCifrado, escopos, conectadaEm: new Date(), expiradaEm: null };
  await db.conexaoGoogle.upsert({ where: { id: 1 }, create: { id: 1, ...dados }, update: dados });
}

/** Só marca a conexão que falhou: uma resposta atrasada não derruba quem acabou de reconectar. */
export async function marcarExpirada(conectadaEm: Date, db: Banco = banco()): Promise<void> {
  await db.conexaoGoogle.updateMany({ where: { id: 1, conectadaEm }, data: { expiradaEm: new Date() } });
}

export async function apagarConexao(db: Banco = banco()): Promise<void> {
  await db.conexaoGoogle.deleteMany();
}
