-- CreateEnum
CREATE TYPE "Status" AS ENUM ('a_fazer', 'fazendo', 'feita');

-- CreateEnum
CREATE TYPE "Prioridade" AS ENUM ('alta', 'media', 'baixa');

-- CreateEnum
CREATE TYPE "Acao" AS ENUM ('criar', 'editar', 'concluir', 'reabrir', 'apagar', 'importar');

-- CreateTable
CREATE TABLE "tarefas" (
    "id" UUID NOT NULL,
    "texto" TEXT NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'a_fazer',
    "data" DATE,
    "hora" TIME(0),
    "est_min" INTEGER,
    "prio" "Prioridade" NOT NULL DEFAULT 'media',
    "projeto" TEXT,
    "adiada" INTEGER NOT NULL DEFAULT 0,
    "feita_em" DATE,
    "extras" JSONB NOT NULL DEFAULT '{}',
    "origem" TEXT,
    "criada_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizada_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tarefas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mudancas" (
    "id" BIGSERIAL NOT NULL,
    "tarefa_id" UUID NOT NULL,
    "acao" "Acao" NOT NULL,
    "origem" TEXT NOT NULL,
    "antes" JSONB,
    "depois" JSONB,
    "em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mudancas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tarefas_origem_key" ON "tarefas"("origem");

-- CreateIndex
CREATE INDEX "tarefas_data_idx" ON "tarefas"("data");

-- CreateIndex
CREATE INDEX "tarefas_status_idx" ON "tarefas"("status");

-- CreateIndex
CREATE INDEX "mudancas_tarefa_id_em_idx" ON "mudancas"("tarefa_id", "em");

-- Regras que o Prisma não descreve no schema (escritas à mão).
ALTER TABLE "tarefas"
    ADD CONSTRAINT "tarefas_texto_preenchido" CHECK (btrim("texto") <> ''),
    ADD CONSTRAINT "tarefas_hora_com_data" CHECK ("hora" IS NULL OR "data" IS NOT NULL),
    ADD CONSTRAINT "tarefas_est_positiva" CHECK ("est_min" IS NULL OR "est_min" > 0),
    ADD CONSTRAINT "tarefas_adiada_positiva" CHECK ("adiada" >= 0),
    ADD CONSTRAINT "tarefas_feita_com_dia" CHECK ("feita_em" IS NULL OR "status" = 'feita');
