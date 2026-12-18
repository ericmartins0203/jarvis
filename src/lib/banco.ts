// O cliente do Prisma, um só por processo. Sem "server-only" de propósito:
// o importador (scripts/) também usa. Quem garante que a tela não leva isto
// ao navegador é src/lib/tarefas/fonte.ts.

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export type Banco = InstanceType<typeof PrismaClient>;

const global = globalThis as { jarvisBanco?: { url: string; cliente: Banco } };

export function bancoConfigurado(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/** O cliente para `url` (padrão: DATABASE_URL). No dev, sobrevive ao recarregar do Next. */
export function banco(url = process.env.DATABASE_URL?.trim()): Banco {
  if (!url) throw new Error("DATABASE_URL não está definida.");
  if (global.jarvisBanco?.url !== url) {
    global.jarvisBanco = { url, cliente: new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) }) };
  }
  return global.jarvisBanco.cliente;
}
