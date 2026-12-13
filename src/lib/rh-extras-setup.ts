import { prisma } from "./prisma";

let ready = false;

/**
 * Tabelas raw (padrão do projeto — sem prisma migrate):
 *  ExameOcupacional      ASO admissional/periódico/retorno/mudança de função/demissional (NR-7)
 *  BancoHorasConfig      quem participa do banco de horas
 *  BancoHorasLancamento  créditos (HE do mês) e débitos (folga compensada, pagamento, ajuste)
 *  EntregaEpi            entrega de EPI e uniforme (NR-6 — ficha com assinatura)
 *  AuditLog              histórico de alterações
 */
export async function ensureRhExtrasTables() {
  if (ready) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ExameOcupacional" (
      "id" TEXT PRIMARY KEY,
      "funcionarioId" TEXT NOT NULL,
      "tipo" TEXT NOT NULL,
      "dataExame" TEXT NOT NULL,
      "dataValidade" TEXT,
      "resultado" TEXT NOT NULL DEFAULT 'APTO',
      "clinica" TEXT,
      "medico" TEXT,
      "observacoes" TEXT,
      "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "BancoHorasConfig" (
      "funcionarioId" TEXT PRIMARY KEY,
      "ativo" INTEGER NOT NULL DEFAULT 1,
      "desde" TEXT NOT NULL,
      "prazoMeses" INTEGER NOT NULL DEFAULT 6,
      "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "BancoHorasLancamento" (
      "id" TEXT PRIMARY KEY,
      "funcionarioId" TEXT NOT NULL,
      "data" TEXT NOT NULL,
      "horas" REAL NOT NULL,
      "tipo" TEXT NOT NULL,
      "competencia" TEXT,
      "observacao" TEXT,
      "usuario" TEXT,
      "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "EntregaEpi" (
      "id" TEXT PRIMARY KEY,
      "funcionarioId" TEXT NOT NULL,
      "data" TEXT NOT NULL,
      "categoria" TEXT NOT NULL DEFAULT 'EPI',
      "item" TEXT NOT NULL,
      "quantidade" INTEGER NOT NULL DEFAULT 1,
      "tamanho" TEXT,
      "ca" TEXT,
      "devolvidoEm" TEXT,
      "observacoes" TEXT,
      "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AuditLog" (
      "id" TEXT PRIMARY KEY,
      "data" TEXT NOT NULL,
      "usuario" TEXT,
      "funcionarioId" TEXT,
      "entidade" TEXT NOT NULL,
      "entidadeId" TEXT,
      "acao" TEXT NOT NULL,
      "resumo" TEXT NOT NULL,
      "detalhes" TEXT
    )`);
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "AuditLog_func" ON "AuditLog" ("funcionarioId", "data")`),
    prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Exame_func" ON "ExameOcupacional" ("funcionarioId")`),
    prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BH_func" ON "BancoHorasLancamento" ("funcionarioId", "data")`),
    prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Epi_func" ON "EntregaEpi" ("funcionarioId")`),
  ]);
  ready = true;
}
