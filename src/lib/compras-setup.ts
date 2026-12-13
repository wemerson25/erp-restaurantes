import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { CAT_ORDER } from "@/lib/seed-produtos";
import { randomUUID } from "crypto";

let tablesReady = false;
let setupPromise: Promise<void> | null = null;

export async function ensureComprasTables() {
  if (tablesReady) return;
  if (setupPromise) return setupPromise;
  setupPromise = _setup();
  return setupPromise;
}

async function _setup() {
  // Create all tables in parallel
  await Promise.all([
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RequisicaoCompra" (
        "id"          TEXT PRIMARY KEY,
        "titulo"      TEXT NOT NULL,
        "descricao"   TEXT NOT NULL DEFAULT '',
        "categoria"   TEXT NOT NULL DEFAULT 'OUTROS',
        "urgencia"    TEXT NOT NULL DEFAULT 'MEDIA',
        "status"      TEXT NOT NULL DEFAULT 'PENDENTE',
        "solicitante" TEXT NOT NULL,
        "restaurante" TEXT,
        "observacoes" TEXT,
        "createdAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ItemRequisicao" (
        "id"            TEXT PRIMARY KEY,
        "requisicaoId"  TEXT NOT NULL,
        "nome"          TEXT NOT NULL,
        "quantidade"    REAL NOT NULL DEFAULT 1,
        "unidade"       TEXT NOT NULL DEFAULT 'un',
        "precoEstimado" REAL,
        "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RequisicaoServico" (
        "id"          TEXT PRIMARY KEY,
        "titulo"      TEXT NOT NULL,
        "descricao"   TEXT NOT NULL DEFAULT '',
        "categoria"   TEXT NOT NULL DEFAULT 'MANUTENCAO',
        "urgencia"    TEXT NOT NULL DEFAULT 'MEDIA',
        "status"      TEXT NOT NULL DEFAULT 'PENDENTE',
        "solicitante" TEXT NOT NULL,
        "restaurante" TEXT,
        "equipamento" TEXT,
        "observacoes" TEXT,
        "createdAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ProdutoEstoque" (
        "id"               TEXT PRIMARY KEY,
        "nome"             TEXT NOT NULL,
        "categoria"        TEXT NOT NULL DEFAULT 'GERAL',
        "unidade"          TEXT NOT NULL DEFAULT 'un',
        "quantidadeAtual"  REAL NOT NULL DEFAULT 0,
        "quantidadeMinima" REAL NOT NULL DEFAULT 0,
        "metaSemanal"      REAL NOT NULL DEFAULT 0,
        "qtdPorPacote"     REAL NOT NULL DEFAULT 1,
        "ilimitado"        INTEGER NOT NULL DEFAULT 0,
        "sacaThresholdCheia" REAL,
        "sacaThresholdMeia"  REAL,
        "restaurante"      TEXT,
        "ordemCategoria"   INTEGER NOT NULL DEFAULT 0,
        "ativo"            INTEGER NOT NULL DEFAULT 1,
        "setor"            TEXT NOT NULL DEFAULT 'Geral',
        "createdAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ContagemSemanal" (
        "id"          TEXT PRIMARY KEY,
        "produtoId"   TEXT NOT NULL,
        "semanaRef"   TEXT NOT NULL,
        "restaurante" TEXT NOT NULL DEFAULT '',
        "qtdContada"  REAL NOT NULL DEFAULT 0,
        "qtdDeposito" REAL NOT NULL DEFAULT 0,
        "responsavel" TEXT,
        "contadoEm"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE("produtoId","semanaRef","restaurante")
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HistoricoEstoque" (
        "id"             TEXT PRIMARY KEY,
        "produtoId"      TEXT NOT NULL,
        "semanaRef"      TEXT NOT NULL,
        "restaurante"    TEXT NOT NULL DEFAULT '',
        "estoqueInicial" REAL NOT NULL DEFAULT 0,
        "comprasDia"     REAL NOT NULL DEFAULT 0,
        "contagemFim"    REAL NOT NULL DEFAULT 0,
        "createdAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE("produtoId","semanaRef","restaurante")
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Responsavel" (
        "id"        TEXT PRIMARY KEY,
        "nome"      TEXT NOT NULL,
        "telefone"  TEXT NOT NULL DEFAULT '',
        "cargo"     TEXT,
        "ativo"     INTEGER NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PedidoContagem" (
        "id"              TEXT PRIMARY KEY,
        "semanaRef"       TEXT NOT NULL,
        "restaurante"     TEXT NOT NULL DEFAULT '',
        "setor"           TEXT NOT NULL DEFAULT 'Geral',
        "responsavelId"   TEXT,
        "responsavelNome" TEXT,
        "status"          TEXT NOT NULL DEFAULT 'PENDENTE',
        "createdAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE("semanaRef","restaurante","setor")
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Integracao" (
        "id"             TEXT PRIMARY KEY,
        "dataNascimento" TEXT NOT NULL,
        "celular"        TEXT NOT NULL,
        "email"          TEXT NOT NULL,
        "pis"            TEXT NOT NULL,
        "temDependente"  INTEGER NOT NULL DEFAULT 0,
        "cpfDependente"  TEXT,
        "status"         TEXT NOT NULL DEFAULT 'PENDENTE',
        "createdAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "IntegracaoDoc" (
        "id"            TEXT PRIMARY KEY,
        "integracaoId"  TEXT NOT NULL,
        "tipo"          TEXT NOT NULL,
        "nome"          TEXT NOT NULL,
        "dados"         TEXT NOT NULL,
        "mimeType"      TEXT NOT NULL,
        "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Fornecedor" (
        "id"        TEXT PRIMARY KEY,
        "nome"      TEXT NOT NULL UNIQUE,
        "ativo"     INTEGER NOT NULL DEFAULT 1,
        "ordem"     INTEGER NOT NULL DEFAULT 99,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Tarefa" (
        "id"              TEXT PRIMARY KEY,
        "titulo"          TEXT NOT NULL,
        "descricao"       TEXT NOT NULL DEFAULT '',
        "status"          TEXT NOT NULL DEFAULT 'PENDENTE',
        "prioridade"      TEXT NOT NULL DEFAULT 'MEDIA',
        "responsavelId"   TEXT,
        "responsavelNome" TEXT,
        "categoria"       TEXT,
        "prazo"           TEXT,
        "ultimaNotificacao" DATETIME,
        "createdAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
  ]);

  // ALTER TABLE for columns added after initial deploy — all in parallel, errors ignored
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "Integracao" ADD COLUMN "dependentes" TEXT`), // JSON: [{nome,cpf,dataNascimento,invalido}]
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoCompra" ADD COLUMN "responsavelId" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoCompra" ADD COLUMN "responsavelNome" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoCompra" ADD COLUMN "ultimaNotificacao" DATETIME`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoCompra" ADD COLUMN "prazo" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoServico" ADD COLUMN "responsavelId" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoServico" ADD COLUMN "responsavelNome" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoServico" ADD COLUMN "ultimaNotificacao" DATETIME`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RequisicaoServico" ADD COLUMN "prazo" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Responsavel" ADD COLUMN "login" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Responsavel" ADD COLUMN "senha" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Responsavel" ADD COLUMN "permissao" TEXT NOT NULL DEFAULT 'COMPRAS'`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Responsavel" ADD COLUMN "pages" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Responsavel" ADD COLUMN "categorias" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN "pages" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ContagemSemanal" ADD COLUMN "urgente" INTEGER NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ProdutoEstoque" ADD COLUMN "descricao" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "Fornecedor" ADD COLUMN "aviso" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ProdutoEstoque" ADD COLUMN "pedidoAgregado" INTEGER NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ContagemSemanal" ADD COLUMN "naoPrecisa" INTEGER NOT NULL DEFAULT 0`),
  ]);

  // Seed inicial da lista de fornecedores/categorias a partir dos valores já usados nos produtos
  const fornecedorCount = await prisma.$queryRawUnsafe<{ c: number }[]>(
    `SELECT COUNT(*) as c FROM "Fornecedor"`,
  );
  if ((fornecedorCount[0]?.c ?? 0) === 0) {
    for (const [nome, ordem] of Object.entries(CAT_ORDER)) {
      await prisma.$executeRawUnsafe(
        `INSERT OR IGNORE INTO "Fornecedor" ("id","nome","ordem") VALUES (?,?,?)`,
        randomUUID(), nome, ordem,
      );
    }
  }

  // Remove legacy admin account from production
  await prisma.user.deleteMany({ where: { email: "admin@restaurantes.com" } }).catch(() => {});

  // Backfill login for existing responsaveis without one
  const semLogin = await prisma.$queryRawUnsafe<{ id: string; nome: string }[]>(
    `SELECT id, nome FROM "Responsavel" WHERE (login IS NULL OR login='') AND ativo=1`,
  );
  for (const r of semLogin) {
    const login = r.nome.split(/\s+/)[0]
      .normalize("NFD").replace(/\p{Mn}/gu, "")
      .toLowerCase().replace(/[^a-z0-9]/g, "");
    await prisma.$executeRawUnsafe(`UPDATE "Responsavel" SET login=? WHERE id=?`, login, r.id);
  }

  // Seed admin user
  try {
    const hashed = await hashPassword("Ykedin@2025");
    await prisma.user.upsert({
      where: { email: "wemersonpetala@gmail.com" },
      update: {},
      create: {
        name: "Wemerson",
        email: "wemersonpetala@gmail.com",
        password: hashed,
        role: "ADMIN",
      },
    });
  } catch { /* already exists */ }

  tablesReady = true;
}
