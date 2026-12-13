import { randomUUID } from "crypto";
import { prisma } from "./prisma";
import { ensureRhExtrasTables } from "./rh-extras-setup";

// Banco de horas por acordo individual escrito (CLT art. 59 §5º): compensação em até 6 meses.
// Fluxo:
//  - Participante: as HE 50% do mês vão para o banco (CREDITO_FOLHA) em vez de serem pagas.
//    HE 100% (folga/feriado) continuam sendo pagas.
//  - Débitos: COMPENSACAO (folga/saída antecipada combinada), PAGAMENTO (horas pagas como HE 50%
//    na folha da competência informada — obrigatório para saldo vencido), AJUSTE (±).
//  - Vencimento FIFO: os débitos consomem os créditos mais antigos; crédito com mais de
//    `prazoMeses` ainda não compensado está VENCIDO e deve ser pago.

export const TIPOS_LANCAMENTO = {
  CREDITO_FOLHA: "Crédito (HE do mês)",
  CREDITO_MANUAL: "Crédito manual",
  COMPENSACAO: "Compensação (folga / saída)",
  PAGAMENTO: "Pagamento em folha",
  AJUSTE: "Ajuste",
} as const;

export interface LancamentoBH {
  id: string;
  funcionarioId: string;
  data: string;
  horas: number;
  tipo: keyof typeof TIPOS_LANCAMENTO;
  competencia: string | null;
  observacao: string | null;
  usuario: string | null;
}

export interface ConfigBH { funcionarioId: string; ativo: boolean; desde: string; prazoMeses: number }

export interface ResumoBH {
  saldo: number;
  /** créditos ainda não consumidos, com vencimento */
  abertos: { data: string; horas: number; vence: string; diasParaVencer: number }[];
  vencidas: number;
  vencendo30: number;
}

function addMeses(data: string, meses: number): string {
  const [y, m, d] = data.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + meses, d)).toISOString().slice(0, 10);
}

export function resumirBanco(lanc: LancamentoBH[], prazoMeses = 6, hoje = new Date()): ResumoBH {
  const ord = [...lanc].sort((a, b) => a.data.localeCompare(b.data));
  const creditos = ord.filter((l) => l.horas > 0).map((l) => ({ data: l.data, horas: l.horas }));
  let debito = -ord.filter((l) => l.horas < 0).reduce((s, l) => s + l.horas, 0);
  for (const c of creditos) {
    const usa = Math.min(c.horas, debito);
    c.horas -= usa; debito -= usa;
  }
  const hojeStr = hoje.toISOString().slice(0, 10);
  const abertos = creditos.filter((c) => c.horas > 0.001).map((c) => {
    const vence = addMeses(c.data, prazoMeses);
    return { data: c.data, horas: Math.round(c.horas * 100) / 100, vence, diasParaVencer: Math.round((Date.parse(vence) - Date.parse(hojeStr)) / 86400000) };
  });
  const saldo = Math.round(ord.reduce((s, l) => s + l.horas, 0) * 100) / 100;
  return {
    saldo,
    abertos,
    vencidas: Math.round(abertos.filter((a) => a.diasParaVencer < 0).reduce((s, a) => s + a.horas, 0) * 100) / 100,
    vencendo30: Math.round(abertos.filter((a) => a.diasParaVencer >= 0 && a.diasParaVencer <= 30).reduce((s, a) => s + a.horas, 0) * 100) / 100,
  };
}

export async function getConfigsBanco(funcionarioIds?: string[]): Promise<Map<string, ConfigBH>> {
  await ensureRhExtrasTables();
  const rows = await prisma.$queryRawUnsafe<{ funcionarioId: string; ativo: number; desde: string; prazoMeses: number }[]>(
    `SELECT funcionarioId, ativo, desde, prazoMeses FROM "BancoHorasConfig"` +
      (funcionarioIds?.length ? ` WHERE funcionarioId IN (${funcionarioIds.map(() => "?").join(",")})` : ""),
    ...(funcionarioIds ?? []),
  );
  return new Map(rows.map((r) => [r.funcionarioId, { funcionarioId: r.funcionarioId, ativo: r.ativo === 1, desde: r.desde, prazoMeses: r.prazoMeses }]));
}

export async function getLancamentos(funcionarioId: string): Promise<LancamentoBH[]> {
  await ensureRhExtrasTables();
  return prisma.$queryRawUnsafe<LancamentoBH[]>(
    `SELECT id, funcionarioId, data, horas, tipo, competencia, observacao, usuario FROM "BancoHorasLancamento" WHERE funcionarioId = ? ORDER BY data DESC, createdAt DESC`,
    funcionarioId,
  );
}

/** Horas de PAGAMENTO do banco lançadas para a competência (viram HE 50% pagas na folha). */
export async function horasPagamentoBanco(competencia: string, funcionarioIds: string[]): Promise<Map<string, number>> {
  await ensureRhExtrasTables();
  if (funcionarioIds.length === 0) return new Map();
  const rows = await prisma.$queryRawUnsafe<{ funcionarioId: string; horas: number }[]>(
    `SELECT funcionarioId, -SUM(horas) as horas FROM "BancoHorasLancamento" WHERE tipo = 'PAGAMENTO' AND competencia = ? AND funcionarioId IN (${funcionarioIds.map(() => "?").join(",")}) GROUP BY funcionarioId`,
    competencia, ...funcionarioIds,
  );
  return new Map(rows.map((r) => [r.funcionarioId, Number(r.horas) || 0]));
}

/** Credita as HE 50% da folha no banco (substitui o crédito anterior da mesma competência). */
export async function creditarFolha(funcionarioId: string, competencia: string, horas: number, usuario?: string) {
  await ensureRhExtrasTables();
  await prisma.$executeRawUnsafe(`DELETE FROM "BancoHorasLancamento" WHERE funcionarioId = ? AND tipo = 'CREDITO_FOLHA' AND competencia = ?`, funcionarioId, competencia);
  if (horas <= 0) return;
  const [y, m] = competencia.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "BancoHorasLancamento" (id, funcionarioId, data, horas, tipo, competencia, observacao, usuario) VALUES (?,?,?,?,?,?,?,?)`,
    randomUUID(), funcionarioId, ultimoDia, Math.round(horas * 100) / 100, "CREDITO_FOLHA", competencia, "HE 50% do mês (folha)", usuario ?? null,
  );
}

export async function removerCreditoFolha(funcionarioId: string, competencia: string) {
  await ensureRhExtrasTables();
  await prisma.$executeRawUnsafe(`DELETE FROM "BancoHorasLancamento" WHERE funcionarioId = ? AND tipo = 'CREDITO_FOLHA' AND competencia = ?`, funcionarioId, competencia);
}
