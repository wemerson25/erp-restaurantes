import { prisma } from "./prisma";

let migrated = false;

export async function ensureFuncionarioColumns() {
  if (migrated) return;
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "Funcionario" ADD COLUMN "tipoDemissao" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Funcionario" ADD COLUMN "restauranteContratacaoId" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Funcionario" ADD COLUMN "senhaPortal" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Funcionario" ADD COLUMN "desligamentoSnapshot" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "FolhaPagamento" ADD COLUMN "salarioFamilia" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "FolhaPagamento" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'MENSAL'`),
    prisma.$executeRawUnsafe(`ALTER TABLE "FolhaPagamento" ADD COLUMN "detalhes" TEXT`),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Dependente" (
        "id"             TEXT PRIMARY KEY,
        "funcionarioId"  TEXT NOT NULL,
        "nome"           TEXT NOT NULL,
        "cpf"            TEXT,
        "dataNascimento" DATETIME NOT NULL,
        "parentesco"     TEXT NOT NULL DEFAULT 'FILHO',
        "invalido"       BOOLEAN NOT NULL DEFAULT false,
        "deduzIrrf"      BOOLEAN NOT NULL DEFAULT true,
        "createdAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Holerite" (
        "id"            TEXT PRIMARY KEY,
        "funcionarioId" TEXT NOT NULL,
        "competencia"   TEXT NOT NULL,
        "nome"          TEXT NOT NULL,
        "dados"         TEXT NOT NULL,
        "mimeType"      TEXT NOT NULL,
        "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "FuncionarioDoc" (
        "id"           TEXT PRIMARY KEY,
        "funcionarioId" TEXT NOT NULL,
        "tipo"         TEXT NOT NULL,
        "nome"         TEXT NOT NULL,
        "dados"        TEXT NOT NULL,
        "mimeType"     TEXT NOT NULL,
        "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TransferenciaUnidade" (
        "id"                   TEXT PRIMARY KEY,
        "funcionarioId"        TEXT NOT NULL,
        "restauranteOrigemId"  TEXT NOT NULL,
        "restauranteDestinoId" TEXT NOT NULL,
        "tipo"                 TEXT NOT NULL DEFAULT 'TRABALHO',
        "motivo"               TEXT,
        "data"                 DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "createdAt"            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ComponenteSalarial" (
        "id"            TEXT PRIMARY KEY,
        "funcionarioId" TEXT NOT NULL,
        "tipo"          TEXT NOT NULL,
        "valor"         REAL NOT NULL,
        "natureza"      TEXT NOT NULL,
        "observacoes"   TEXT,
        "ativo"         BOOLEAN NOT NULL DEFAULT true,
        "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
  ]);
  migrated = true;
}
