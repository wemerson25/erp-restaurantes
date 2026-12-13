import { prisma } from "./prisma";
import { randomUUID } from "crypto";
import { ensureLimpezaTables } from "./limpeza-setup";
import { lerEquipes, lerAtribuicoes, addDias } from "./escala-atendimento";
import { distribuirSemana, type AtribAdicional, type Periodo, type PeriodoTarefa, type TarefaAdicional } from "./tarefas-adicionais";

// Tarefas adicionais do atendimento (cadastro + atribuições por semana). Tabelas próprias —
// não se misturam com "AtribuicaoLimpeza", então o rodízio da limpeza não muda.

let ready = false;

export async function ensureAdicionaisTables() {
  if (ready) return;
  await ensureLimpezaTables();
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "TarefaAdicional" (
      "id"            TEXT PRIMARY KEY,
      "restauranteId" TEXT NOT NULL,
      "nome"          TEXT NOT NULL,
      "peso"          REAL NOT NULL DEFAULT 1,
      "dias"          TEXT NOT NULL,
      "periodo"       TEXT NOT NULL DEFAULT 'QUALQUER',
      "caixaPode"     INTEGER NOT NULL DEFAULT 1,
      "permiteDupla"  INTEGER NOT NULL DEFAULT 1,
      "ativo"         INTEGER NOT NULL DEFAULT 1,
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AtribuicaoTarefaAdicional" (
      "id"            TEXT PRIMARY KEY,
      "restauranteId" TEXT NOT NULL,
      "semanaInicio"  TEXT NOT NULL,
      "tarefaId"      TEXT NOT NULL,
      "ocorrencia"    INTEGER NOT NULL DEFAULT 0,
      "diaAlvo"       INTEGER NOT NULL,
      "data"          TEXT NOT NULL,
      "periodo"       TEXT NOT NULL,
      "nome"          TEXT NOT NULL,
      "funcionarioId" TEXT NOT NULL,
      "peso"          REAL NOT NULL,
      "manual"        INTEGER NOT NULL DEFAULT 0,
      "aviso"         TEXT NOT NULL DEFAULT '',
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AtribuicaoTarefaAdicional_rest_data" ON "AtribuicaoTarefaAdicional" ("restauranteId", "data")`,
  );
  // Cada tarefa vale só para a semana (seg) em que foi cadastrada; na semana seguinte é cadastrada de novo.
  await prisma.$executeRawUnsafe(`ALTER TABLE "TarefaAdicional" ADD COLUMN "semanaInicio" TEXT`).catch(() => {});
  // Tarefas antigas (sem semana): ficam na última semana em que foram distribuídas, ou na semana atual.
  await prisma.$executeRawUnsafe(
    `UPDATE "TarefaAdicional" SET semanaInicio = COALESCE(
       (SELECT MAX(a.semanaInicio) FROM "AtribuicaoTarefaAdicional" a WHERE a.tarefaId = "TarefaAdicional".id), ?)
     WHERE semanaInicio IS NULL`,
    segundaDaSemanaAtual(),
  );
  ready = true;
}

/** Segunda-feira da semana atual (horário de Brasília), YYYY-MM-DD. */
function segundaDaSemanaAtual(): string {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  return addDias(hoje, -((dow + 6) % 7));
}

export const ehSemanaValida = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T12:00:00Z`).getUTCDay() === 1;

type TarefaRow = { id: string; nome: string; peso: number; dias: string; periodo: string; caixaPode: number; permiteDupla: number; ativo: number };

const toTarefa = (r: TarefaRow): TarefaAdicional & { ativo: boolean } => ({
  id: r.id, nome: r.nome, peso: Number(r.peso),
  dias: r.dias.split(",").filter((x) => x !== "").map(Number),
  periodo: (["ALMOCO", "JANTAR"].includes(r.periodo) ? r.periodo : "QUALQUER") as PeriodoTarefa,
  caixaPode: Number(r.caixaPode) === 1, permiteDupla: Number(r.permiteDupla) === 1, ativo: Number(r.ativo) === 1,
});

/** Tarefas cadastradas para a semana que começa em `semanaInicio` (segunda). */
export async function listarTarefasAdicionais(restauranteId: string, semanaInicio: string) {
  await ensureAdicionaisTables();
  const rows = await prisma.$queryRawUnsafe<TarefaRow[]>(
    `SELECT id, nome, peso, dias, periodo, caixaPode, permiteDupla, ativo FROM "TarefaAdicional" WHERE restauranteId=? AND semanaInicio=? ORDER BY createdAt`,
    restauranteId, semanaInicio,
  );
  return rows.map(toTarefa);
}

export interface TarefaAdicionalInput { nome: string; peso: number; dias: number[]; periodo: PeriodoTarefa; caixaPode: boolean; permiteDupla: boolean; ativo: boolean }

/** Valida o corpo vindo da tela; devolve mensagem de erro ou os dados limpos. */
export function validarTarefa(b: Record<string, unknown>): TarefaAdicionalInput | string {
  const nome = typeof b.nome === "string" ? b.nome.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  if (!nome) return "Informe o nome da tarefa";
  const peso = Number(String(b.peso ?? 1).replace(",", "."));
  if (!Number.isFinite(peso) || peso <= 0 || peso > 10) return "Peso deve ser entre 0,5 e 10";
  // ordem seg → dom: o índice do dia é a "ocorrência" gravada nas atribuições
  const dias = [...new Set((Array.isArray(b.dias) ? b.dias : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    .sort((a, c) => ((a + 6) % 7) - ((c + 6) % 7));
  if (dias.length === 0) return "Escolha pelo menos um dia da semana";
  const periodo = (["ALMOCO", "JANTAR"].includes(String(b.periodo)) ? b.periodo : "QUALQUER") as PeriodoTarefa;
  if (periodo === "ALMOCO" && dias.every((d) => d === 0 || d === 6)) return "Não há almoço aos sábados e domingos";
  return { nome, peso: Math.round(peso * 10) / 10, dias, periodo, caixaPode: b.caixaPode !== false, permiteDupla: b.permiteDupla !== false, ativo: b.ativo !== false };
}

/** Cria (na semana `semanaInicio`) ou edita uma tarefa. Ao editar, a semana não muda. */
export async function salvarTarefaAdicional(restauranteId: string, id: string | null, t: TarefaAdicionalInput, semanaInicio?: string) {
  await ensureAdicionaisTables();
  const vals = [t.nome, t.peso, t.dias.join(","), t.periodo, t.caixaPode ? 1 : 0, t.permiteDupla ? 1 : 0, t.ativo ? 1 : 0];
  if (id) {
    return prisma.$executeRawUnsafe(
      `UPDATE "TarefaAdicional" SET nome=?, peso=?, dias=?, periodo=?, caixaPode=?, permiteDupla=?, ativo=?, updatedAt=CURRENT_TIMESTAMP WHERE id=? AND restauranteId=?`,
      ...vals, id, restauranteId,
    );
  }
  if (!semanaInicio) throw new Error("semanaInicio obrigatório ao criar tarefa");
  return prisma.$executeRawUnsafe(
    `INSERT INTO "TarefaAdicional" (id, restauranteId, nome, peso, dias, periodo, caixaPode, permiteDupla, ativo, semanaInicio) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    randomUUID(), restauranteId, ...vals, semanaInicio,
  );
}

/** Exclui a tarefa (que só existe na semana dela) e as atribuições. */
export async function excluirTarefaAdicional(restauranteId: string, id: string) {
  await ensureAdicionaisTables();
  await prisma.$executeRawUnsafe(`DELETE FROM "AtribuicaoTarefaAdicional" WHERE restauranteId=? AND tarefaId=?`, restauranteId, id);
  return prisma.$executeRawUnsafe(`DELETE FROM "TarefaAdicional" WHERE restauranteId=? AND id=?`, restauranteId, id);
}

export type AtribAdicionalRow = AtribAdicional & { id: string; semanaInicio: string };
type AtribDbRow = Omit<AtribAdicionalRow, "manual"> & { manual: number };

export async function lerAtribuicoesAdicionais(restauranteId: string, inicio: string, fim: string): Promise<AtribAdicionalRow[]> {
  await ensureAdicionaisTables();
  const rows = await prisma.$queryRawUnsafe<AtribDbRow[]>(
    `SELECT id, semanaInicio, tarefaId, ocorrencia, diaAlvo, data, periodo, nome, funcionarioId, peso, manual, aviso FROM "AtribuicaoTarefaAdicional"
     WHERE restauranteId=? AND data>=? AND data<=? ORDER BY data, periodo, nome`,
    restauranteId, inicio, fim,
  );
  return rows.map((r) => ({
    ...r, ocorrencia: Number(r.ocorrencia), diaAlvo: Number(r.diaAlvo), peso: Number(r.peso),
    periodo: r.periodo as Periodo, manual: Number(r.manual) === 1,
  }));
}

/**
 * Distribui as tarefas adicionais da semana (seg–dom) com as equipes atuais.
 * `somenteVazia`: não mexe numa semana que já tem tarefas adicionais.
 * Ajustes manuais são mantidos enquanto a pessoa continuar na equipe do período.
 */
export async function gerarAdicionaisSemana(restauranteId: string, semanaInicio: string, somenteVazia: boolean) {
  await ensureAdicionaisTables();
  const semanaFim = addDias(semanaInicio, 6);
  const [tarefas, existentes, historico, { get }, limpeza] = await Promise.all([
    listarTarefasAdicionais(restauranteId, semanaInicio),
    lerAtribuicoesAdicionais(restauranteId, semanaInicio, semanaFim),
    lerAtribuicoesAdicionais(restauranteId, addDias(semanaInicio, -30), addDias(semanaInicio, -1)),
    lerEquipes(restauranteId, semanaInicio, semanaFim),
    lerAtribuicoes(restauranteId, semanaInicio, semanaFim),
  ]);
  if (somenteVazia && existentes.length > 0) return { pendentes: [], pulada: true };

  const semana = Array.from({ length: 7 }, (_, i) => {
    const data = addDias(semanaInicio, i);
    const e = get(data);
    return { data, ALMOCO: e.ALMOCO, JANTAR: e.JANTAR };
  });
  const cargaLimpeza = new Map<string, number>();
  for (const a of limpeza) cargaLimpeza.set(`${a.data}|${a.funcionarioId}`, (cargaLimpeza.get(`${a.data}|${a.funcionarioId}`) ?? 0) + a.peso);

  const { atribuicoes, pendentes } = distribuirSemana(
    tarefas.filter((t) => t.ativo),
    semana,
    historico,
    cargaLimpeza,
    existentes.filter((r) => r.manual),
  );

  // regrava a semana: só ficam as manuais que continuam valendo
  const mantidas = new Set(atribuicoes.filter((a) => a.manual).map((a) => `${a.tarefaId}|${a.ocorrencia}|${a.data}|${a.funcionarioId}`));
  const remover = existentes.filter((r) => !r.manual || !mantidas.has(`${r.tarefaId}|${r.ocorrencia}|${r.data}|${r.funcionarioId}`)).map((r) => r.id);
  if (remover.length) {
    await prisma.$executeRawUnsafe(`DELETE FROM "AtribuicaoTarefaAdicional" WHERE id IN (${remover.map(() => "?").join(",")})`, ...remover);
  }
  for (const a of atribuicoes.filter((x) => !x.manual)) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AtribuicaoTarefaAdicional" (id, restauranteId, semanaInicio, tarefaId, ocorrencia, diaAlvo, data, periodo, nome, funcionarioId, peso, manual, aviso)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?)`,
      randomUUID(), restauranteId, semanaInicio, a.tarefaId, a.ocorrencia, a.diaAlvo, a.data, a.periodo, a.nome, a.funcionarioId, a.peso, a.aviso,
    );
  }
  return { pendentes, pulada: false };
}
