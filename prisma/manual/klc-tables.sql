-- Las dos tablas del Karyana Loyalty Club.
--
-- PARA QUÉ ES ESTO
--
-- Normalmente basta con `npm run db:push`. Si tu computadora no alcanza
-- Neon (error P1001: "Can't reach database server"), pega este archivo
-- en el editor SQL de Neon, en el navegador: eso corre del lado del
-- servidor y no depende de tu red ni de tu puerto 5432.
--
--   Neon → tu proyecto → SQL Editor → pegar todo → Run
--
-- Es exactamente lo que `db:push` haría: lo generó Prisma a partir del
-- esquema, no está escrito a mano.
--
-- SE PUEDE CORRER VARIAS VECES. Todo lleva IF NOT EXISTS, así que si lo
-- pegas dos veces la segunda no hace nada y no marca error.
--
-- NO TOCA NINGUNA TABLA QUE YA EXISTA. Solo crea dos nuevas. La tabla
-- de usuarios no cambia de forma: la relación con User vive en Prisma,
-- no es una columna. Por eso, si algo saliera mal aquí, el login y los
-- pedidos siguen funcionando igual.
--
-- DESPUÉS DE CORRERLO: vuelve a desplegar en Vercel, y luego entra a
-- Admin → Karyana Loyalty Club → "Dar los KLC de la historia", para que
-- tus clientes de siempre no empiecen todos en Básico.

-- El tipo de crédito: por qué se dio.
DO $$
BEGIN
  CREATE TYPE "KlcKind" AS ENUM ('PURCHASE', 'SPEND', 'REFERRAL', 'EXPLORATION');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

-- Cada crédito, con su motivo y su referencia.
CREATE TABLE IF NOT EXISTS "KlcEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "KlcKind" NOT NULL,
    "credits" INTEGER NOT NULL,
    "ref" TEXT NOT NULL,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KlcEvent_pkey" PRIMARY KEY ("id")
);

-- El nivel que tiene hoy cada cliente, y desde cuándo.
CREATE TABLE IF NOT EXISTS "KlcStanding" (
    "userId" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'BASICO',
    "heldSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "personalPurchases" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KlcStanding_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX IF NOT EXISTS "KlcEvent_userId_createdAt_idx" ON "KlcEvent"("userId", "createdAt");

-- El índice que impide pagar dos veces el mismo crédito. Es lo que hace
-- que el recálculo y el botón de recuperar historia se puedan correr
-- las veces que haga falta.
CREATE UNIQUE INDEX IF NOT EXISTS "KlcEvent_userId_kind_ref_key" ON "KlcEvent"("userId", "kind", "ref");

CREATE INDEX IF NOT EXISTS "KlcStanding_tier_idx" ON "KlcStanding"("tier");

DO $$
BEGIN
  ALTER TABLE "KlcEvent" ADD CONSTRAINT "KlcEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  ALTER TABLE "KlcStanding" ADD CONSTRAINT "KlcStanding_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;
