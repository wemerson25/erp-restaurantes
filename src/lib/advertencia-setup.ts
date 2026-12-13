import { prisma } from "./prisma";

let migrated = false;

export async function ensureAdvertenciaColumns() {
  if (migrated) return;
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "Advertencia" ADD COLUMN "documento" TEXT`),
  ]);
  migrated = true;
}
