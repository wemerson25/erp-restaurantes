import { randomUUID } from "crypto";
import { prisma } from "./prisma";
import { ensureRhExtrasTables } from "./rh-extras-setup";

export interface AuditEntry {
  usuario?: string | null;
  funcionarioId?: string | null;
  entidade: string;
  entidadeId?: string | null;
  acao: "CRIAR" | "ALTERAR" | "EXCLUIR" | "STATUS" | string;
  resumo: string;
  detalhes?: unknown;
}

/** Registra no histórico. Nunca lança erro — auditoria não pode derrubar a operação principal. */
export async function registrarAuditoria(e: AuditEntry): Promise<void> {
  try {
    await ensureRhExtrasTables();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AuditLog" (id, data, usuario, funcionarioId, entidade, entidadeId, acao, resumo, detalhes) VALUES (?,?,?,?,?,?,?,?,?)`,
      randomUUID(), new Date().toISOString(), e.usuario ?? null, e.funcionarioId ?? null,
      e.entidade, e.entidadeId ?? null, e.acao, e.resumo.slice(0, 500),
      e.detalhes === undefined ? null : JSON.stringify(e.detalhes).slice(0, 8000),
    );
  } catch {
    // best-effort
  }
}

const fmt = (v: unknown): string => {
  if (v == null || v === "") return "—";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10);
  return String(v);
};

/** Diferenças campo a campo entre dois objetos (só os campos listados, com rótulo). */
export function diffCampos(
  antes: Record<string, unknown>, depois: Record<string, unknown>, rotulos: Record<string, string>,
): { campo: string; de: string; para: string }[] {
  const out: { campo: string; de: string; para: string }[] = [];
  for (const [k, label] of Object.entries(rotulos)) {
    if (!(k in depois)) continue;
    const a = fmt(antes[k]), b = fmt(depois[k]);
    if (a !== b) out.push({ campo: label, de: a, para: b });
  }
  return out;
}
