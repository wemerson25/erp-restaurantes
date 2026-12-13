import { prisma } from "@/lib/prisma";

let tablesReady = false;
let setupPromise: Promise<void> | null = null;

export async function ensureCaixaTables() {
  if (tablesReady) return;
  if (setupPromise) return setupPromise;
  setupPromise = _setup();
  return setupPromise;
}

async function _setup() {
  await Promise.all([
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ConferenciaCaixa" (
        "id"                          TEXT PRIMARY KEY,
        "restaurante"                 TEXT NOT NULL DEFAULT '',
        "data"                        TEXT NOT NULL,
        "turno"                       TEXT NOT NULL,
        "status"                      TEXT NOT NULL DEFAULT 'ABERTO',
        "responsavelAbertura"         TEXT,
        "responsavelFechamento"       TEXT,
        "saldoInicialDinheiro"        REAL NOT NULL DEFAULT 0,
        "saldoInicialPix"             REAL NOT NULL DEFAULT 0,
        "saldoInicialPrePago"         REAL NOT NULL DEFAULT 0,
        "saldoFinalDinheiroConferido" REAL,
        "saldoFinalPixConferido"      REAL,
        "saldoFinalPrePagoConferido"  REAL,
        "abertoEm"                    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "fechadoEm"                   DATETIME,
        "createdAt"                   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"                   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE("restaurante","data","turno")
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OperacaoCaixa" (
        "id"                 TEXT PRIMARY KEY,
        "conferenciaCaixaId" TEXT NOT NULL,
        "numero"             INTEGER NOT NULL,
        "observacao"         TEXT,
        "numeroControle"     TEXT,
        "dinheiro"           REAL NOT NULL DEFAULT 0,
        "debito"             REAL NOT NULL DEFAULT 0,
        "credito"            REAL NOT NULL DEFAULT 0,
        "creditoOnline"      REAL NOT NULL DEFAULT 0,
        "refeicao"           REAL NOT NULL DEFAULT 0,
        "alimentacao"        REAL NOT NULL DEFAULT 0,
        "valePresente"       REAL NOT NULL DEFAULT 0,
        "depositoPix"        REAL NOT NULL DEFAULT 0,
        "createdAt"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MovimentoCaixa" (
        "id"                 TEXT PRIMARY KEY,
        "conferenciaCaixaId" TEXT NOT NULL,
        "tipo"               TEXT NOT NULL,
        "carteira"           TEXT NOT NULL,
        "descricao"          TEXT,
        "valor"              REAL NOT NULL DEFAULT 0,
        "horario"            TEXT,
        "createdAt"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ApontamentoCaixa" (
        "id"                 TEXT PRIMARY KEY,
        "conferenciaCaixaId" TEXT NOT NULL,
        "momento"            TEXT NOT NULL,
        "tipo"               TEXT NOT NULL,
        "descricao"          TEXT,
        "responsavel"        TEXT,
        "data"               TEXT,
        "valor"              REAL NOT NULL DEFAULT 0,
        "createdAt"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ContagemCedulasCaixa" (
        "id"                 TEXT PRIMARY KEY,
        "conferenciaCaixaId" TEXT NOT NULL,
        "momento"            TEXT NOT NULL,
        "local"              TEXT NOT NULL,
        "moedasGuardadas"    REAL NOT NULL DEFAULT 0,
        "notas200"           INTEGER NOT NULL DEFAULT 0,
        "notas100"           INTEGER NOT NULL DEFAULT 0,
        "notas50"            INTEGER NOT NULL DEFAULT 0,
        "notas20"            INTEGER NOT NULL DEFAULT 0,
        "notas10"            INTEGER NOT NULL DEFAULT 0,
        "notas5"             INTEGER NOT NULL DEFAULT 0,
        "notas2"             INTEGER NOT NULL DEFAULT 0,
        "moedas1"            INTEGER NOT NULL DEFAULT 0,
        "moedas050"          INTEGER NOT NULL DEFAULT 0,
        "moedas025"          INTEGER NOT NULL DEFAULT 0,
        "moedas010"          INTEGER NOT NULL DEFAULT 0,
        "moedas005"          INTEGER NOT NULL DEFAULT 0,
        UNIQUE("conferenciaCaixaId","momento","local")
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "MaquinaCartao" (
        "id"          TEXT PRIMARY KEY,
        "restaurante" TEXT NOT NULL DEFAULT '',
        "sn"          TEXT NOT NULL,
        "apelido"     TEXT,
        "ativo"       INTEGER NOT NULL DEFAULT 1,
        "createdAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ConciliacaoMaquina" (
        "id"                 TEXT PRIMARY KEY,
        "conferenciaCaixaId" TEXT NOT NULL,
        "maquinaId"          TEXT,
        "snManual"           TEXT,
        "valorRelatorio"     REAL NOT NULL DEFAULT 0,
        "createdAt"          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
  ]);

  // Colunas adicionadas depois do lançamento inicial — ALTER TABLE incremental,
  // erro ignorado se a coluna já existir (mesmo padrão de compras-setup.ts).
  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "MovimentoCaixa" ADD COLUMN "anexo" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "OperacaoCaixa" ADD COLUMN "pixViaChave" INTEGER NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "OperacaoCaixa" ADD COLUMN "anexoPix" TEXT`),
    // Relatório da máquina sai discriminado por forma de pagamento (débito/crédito/PIX/voucher-refeição),
    // não um valor único — substitui "valorRelatorio" (mantida por compatibilidade, não é mais lida/escrita).
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "valorDebito" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "valorCredito" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "valorPix" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "valorVoucher" REAL NOT NULL DEFAULT 0`),
    // Às vezes a conta de outro restaurante é passada nessa máquina (máquina emprestada, ou
    // erro de operador) — o relatório da máquina sai maior que o esperado do próprio sistema.
    // Esses campos guardam a fatia de cada categoria que não é venda daqui, pra abater do
    // conferido e a diferença mostrar "sobra explicada" em vez de quebra sem motivo.
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "outroRestauranteNome" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "outroDebito" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "outroCredito" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "outroPix" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ConciliacaoMaquina" ADD COLUMN "outroVoucher" REAL NOT NULL DEFAULT 0`),
    // Saída não lançada / pendência ("devendo") passam a ser rastreadas independente da
    // conferência onde foram registradas — "restaurante" denormalizado permite consultar
    // pendências em aberto de uma unidade sem depender de qual turno as originou; "status"
    // controla se ainda está em aberto (reaparece em todo caixa novo da unidade até ser
    // paga) ou já foi paga (vai pro histórico).
    prisma.$executeRawUnsafe(`ALTER TABLE "ApontamentoCaixa" ADD COLUMN "restaurante" TEXT NOT NULL DEFAULT ''`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ApontamentoCaixa" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ABERTA'`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ApontamentoCaixa" ADD COLUMN "pagoEm" DATETIME`),
    prisma.$executeRawUnsafe(`ALTER TABLE "ApontamentoCaixa" ADD COLUMN "pagoPor" TEXT`),
    // iFood e Pede.aí são apps de delivery com pagamento online, fora da maquininha — igual
    // "creditoOnline", mas rastreados à parte porque cada um cai numa conta/repasse diferente.
    prisma.$executeRawUnsafe(`ALTER TABLE "OperacaoCaixa" ADD COLUMN "ifoodOnline" REAL NOT NULL DEFAULT 0`),
    prisma.$executeRawUnsafe(`ALTER TABLE "OperacaoCaixa" ADD COLUMN "pedeaiOnline" REAL NOT NULL DEFAULT 0`),
  ]);

  tablesReady = true;
}
