import { prisma } from "./prisma";
import { ensureEscalaTables } from "./escala-setup";
import { randomUUID } from "crypto";

// Escala do atendimento (só Ykedin Jacobina — Oriental): tarefas de limpeza por período e
// histórico de quem fez o quê, para o rodízio com peso.

export const TAREFAS_PADRAO = [
  { codigo: "SALAO2",   nome: "2º salão e banheiros dos clientes",    peso: 3, momento: "FECHAMENTO", ordem: 1 },
  { codigo: "SALAO1",   nome: "1º salão",                             peso: 2, momento: "FECHAMENTO", ordem: 2 },
  { codigo: "CORREDOR", nome: "Corredor e banheiro dos colaboradores", peso: 2, momento: "FECHAMENTO", ordem: 3 },
  { codigo: "KIDS",     nome: "Espaço kids",                          peso: 1, momento: "ABERTURA",   ordem: 4 },
];

let ready = false;

export async function ensureLimpezaTables() {
  if (ready) return;
  await ensureEscalaTables();
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "TarefaLimpeza" (
      "id"            TEXT PRIMARY KEY,
      "restauranteId" TEXT NOT NULL,
      "codigo"        TEXT NOT NULL,
      "nome"          TEXT NOT NULL,
      "peso"          REAL NOT NULL DEFAULT 1,
      "momento"       TEXT NOT NULL,
      "ordem"         INTEGER NOT NULL DEFAULT 0,
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE ("restauranteId", "codigo")
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AtribuicaoLimpeza" (
      "id"            TEXT PRIMARY KEY,
      "restauranteId" TEXT NOT NULL,
      "data"          TEXT NOT NULL,
      "periodo"       TEXT NOT NULL,
      "tarefaCodigo"  TEXT NOT NULL,
      "parte"         TEXT NOT NULL DEFAULT '',
      "descricao"     TEXT NOT NULL,
      "funcionarioId" TEXT NOT NULL,
      "peso"          REAL NOT NULL,
      "manual"        INTEGER NOT NULL DEFAULT 0,
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  // reforços da equipe que não estão na Escala Semanal da loja: diaristas (só o nome) e
  // colaboradores emprestados de outra loja
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "EquipeAtendimentoExtra" (
      "id"            TEXT PRIMARY KEY,
      "restauranteId" TEXT NOT NULL,
      "data"          TEXT NOT NULL,
      "periodo"       TEXT NOT NULL,
      "tipo"          TEXT NOT NULL,
      "nome"          TEXT NOT NULL,
      "funcionarioId" TEXT,
      "caixa"         INTEGER NOT NULL DEFAULT 0,
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AtribuicaoLimpeza_rest_data" ON "AtribuicaoLimpeza" ("restauranteId", "data")`,
  );
  ready = true;
}

/** Restaurante onde a escala do atendimento vale: Ykedin Jacobina (Oriental, não Capim Grosso). */
export async function getRestauranteAtendimento(): Promise<{ id: string; nome: string } | null> {
  const rs = await prisma.restaurante.findMany({ select: { id: true, nome: true } });
  return rs.find((r) => /oriental/i.test(r.nome) && !/capim/i.test(r.nome)) ?? null;
}

export interface TarefaRow { codigo: string; nome: string; peso: number; momento: string; ordem: number }

export async function getTarefas(restauranteId: string): Promise<TarefaRow[]> {
  await ensureLimpezaTables();
  let rows = await prisma.$queryRawUnsafe<TarefaRow[]>(
    `SELECT codigo, nome, peso, momento, ordem FROM "TarefaLimpeza" WHERE restauranteId=? ORDER BY ordem`, restauranteId,
  );
  if (rows.length < TAREFAS_PADRAO.length) {
    for (const t of TAREFAS_PADRAO) {
      await prisma.$executeRawUnsafe(
        `INSERT OR IGNORE INTO "TarefaLimpeza" (id, restauranteId, codigo, nome, peso, momento, ordem) VALUES (?,?,?,?,?,?,?)`,
        randomUUID(), restauranteId, t.codigo, t.nome, t.peso, t.momento, t.ordem,
      );
    }
    rows = await prisma.$queryRawUnsafe<TarefaRow[]>(
      `SELECT codigo, nome, peso, momento, ordem FROM "TarefaLimpeza" WHERE restauranteId=? ORDER BY ordem`, restauranteId,
    );
  }
  return rows.map((r) => ({ ...r, peso: Number(r.peso), ordem: Number(r.ordem) }));
}
