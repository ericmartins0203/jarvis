import { defineConfig } from "prisma/config";

// O Prisma 7 não lê o .env sozinho. Fora do Docker, ele vem do arquivo;
// no container, as variáveis já estão no ambiente e o arquivo não existe.
try {
  process.loadEnvFile();
} catch {
  // sem .env: segue com o ambiente
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `generate` não precisa do banco; `migrate` precisa.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
