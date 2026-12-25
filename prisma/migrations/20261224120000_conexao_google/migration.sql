-- CreateTable
CREATE TABLE "conexao_google" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "token_cifrado" TEXT NOT NULL,
    "escopos" TEXT[],
    "conectada_em" TIMESTAMPTZ(3) NOT NULL,
    "expirada_em" TIMESTAMPTZ(3),

    CONSTRAINT "conexao_google_pkey" PRIMARY KEY ("id")
);

-- Regra que o Prisma não descreve no schema (escrita à mão): uma conexão só.
ALTER TABLE "conexao_google" ADD CONSTRAINT "conexao_google_uma_so" CHECK ("id" = 1);
