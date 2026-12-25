-- CreateEnum
CREATE TYPE "OrigemDaHora" AS ENUM ('sugestao', 'timer', 'manual');

-- CreateTable
CREATE TABLE "horas" (
    "id" UUID NOT NULL,
    "data" DATE NOT NULL,
    "projeto" TEXT NOT NULL,
    "minutos" INTEGER NOT NULL,
    "origem" "OrigemDaHora" NOT NULL,
    "nota" TEXT,
    "criada_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizada_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "horas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cronometro" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "projeto" TEXT NOT NULL,
    "inicio" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cronometro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "horas_data_idx" ON "horas"("data");

-- Regras que o Prisma não descreve no schema (escritas à mão).
-- Uma sugestão por dia e projeto. É um EXCLUDE, e não um índice único parcial,
-- porque o Prisma compara índices parciais com o schema e acusaria diferença.
ALTER TABLE "horas"
    ADD CONSTRAINT "horas_minutos_no_dia" CHECK ("minutos" BETWEEN 0 AND 1440),
    ADD CONSTRAINT "horas_zero_so_descartada" CHECK ("minutos" > 0 OR "origem" = 'sugestao'),
    ADD CONSTRAINT "horas_projeto_preenchido" CHECK (btrim("projeto") <> '' AND char_length("projeto") <= 120),
    ADD CONSTRAINT "horas_nota_curta" CHECK ("nota" IS NULL OR (btrim("nota") <> '' AND char_length("nota") <= 200)),
    ADD CONSTRAINT "horas_uma_sugestao" EXCLUDE USING btree ("data" WITH =, "projeto" WITH =) WHERE ("origem" = 'sugestao');

ALTER TABLE "cronometro"
    ADD CONSTRAINT "cronometro_um_so" CHECK ("id" = 1),
    ADD CONSTRAINT "cronometro_projeto_preenchido" CHECK (btrim("projeto") <> '' AND char_length("projeto") <= 120);
