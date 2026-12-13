import { prisma } from "./prisma";

let migrated = false;

export async function ensureFeriasColumns() {
  if (migrated) return;
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "Ferias" ADD COLUMN "lembrete30Enviado" INTEGER NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Ferias" ADD COLUMN "lembretePagamentoEnviado" INTEGER NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Ferias" ADD COLUMN "periodoReferencia" INTEGER`),
  ]);
  migrated = true;
}
