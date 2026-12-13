import { prisma } from "@/lib/prisma";

let tablesReady = false;
let setupPromise: Promise<void> | null = null;

export async function ensureProducaoTables() {
  if (tablesReady) return;
  if (setupPromise) return setupPromise;
  setupPromise = _setup();
  return setupPromise;
}

async function _setup() {
  await Promise.all([
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Prato" (
        "id"               TEXT PRIMARY KEY,
        "nome"             TEXT NOT NULL,
        "categoria"        TEXT NOT NULL DEFAULT 'GERAL',
        "restaurante"      TEXT NOT NULL DEFAULT '',
        "tempoAlvoMinutos" REAL NOT NULL DEFAULT 0,
        "ativo"            INTEGER NOT NULL DEFAULT 1,
        "createdAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RegistroTempoPrato" (
        "id"           TEXT PRIMARY KEY,
        "pratoId"      TEXT NOT NULL,
        "restaurante"  TEXT NOT NULL DEFAULT '',
        "responsavel"  TEXT,
        "inicio"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "fim"          DATETIME,
        "tempoMinutos" REAL,
        "status"       TEXT NOT NULL DEFAULT 'EM_ANDAMENTO',
        "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
  ]);

  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroTempoPrato" ADD COLUMN "mesa" TEXT`),
  ]);

  tablesReady = true;
}
