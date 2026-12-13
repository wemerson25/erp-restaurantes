import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureRhExtrasTables } from "@/lib/rh-extras-setup";
import { getConfigsBanco, getLancamentos, resumirBanco, TIPOS_LANCAMENTO } from "@/lib/banco-horas";
import { registrarAuditoria } from "@/lib/audit";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const [cfgs, lancamentos] = await Promise.all([getConfigsBanco([id]), getLancamentos(id)]);
  const config = cfgs.get(id) ?? null;
  return NextResponse.json({ config, lancamentos, resumo: resumirBanco(lancamentos, config?.prazoMeses ?? 6) });
}

/** Ativa/desativa o banco de horas do colaborador. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const b = await req.json() as { ativo: boolean; desde?: string; prazoMeses?: number };
  const desde = b.desde && DATA.test(b.desde) ? b.desde : new Date().toISOString().slice(0, 10);
  const prazo = Math.max(1, Math.min(12, Number(b.prazoMeses) || 6));
  await prisma.$executeRawUnsafe(
    `INSERT INTO "BancoHorasConfig" (funcionarioId, ativo, desde, prazoMeses, updatedAt) VALUES (?,?,?,?,?)
     ON CONFLICT(funcionarioId) DO UPDATE SET ativo=excluded.ativo, desde=excluded.desde, prazoMeses=excluded.prazoMeses, updatedAt=excluded.updatedAt`,
    id, b.ativo ? 1 : 0, desde, prazo, new Date().toISOString(),
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "BancoHoras", entidadeId: id, acao: "ALTERAR", resumo: b.ativo ? `Banco de horas ativado desde ${desde} (prazo ${prazo} meses)` : "Banco de horas desativado" });
  return NextResponse.json({ ok: true });
}

/** Novo lançamento: horas positivas = crédito, negativas = débito (o sinal é forçado pelo tipo). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const b = await req.json() as { data: string; horas: number; tipo: string; competencia?: string; observacao?: string };
  if (!DATA.test(b.data ?? "") || !(b.tipo in TIPOS_LANCAMENTO) || b.tipo === "CREDITO_FOLHA")
    return NextResponse.json({ error: "Informe data, tipo e horas" }, { status: 400 });
  let horas = Number(b.horas);
  if (!isFinite(horas) || horas === 0) return NextResponse.json({ error: "Horas inválidas" }, { status: 400 });
  if (b.tipo === "COMPENSACAO" || b.tipo === "PAGAMENTO") horas = -Math.abs(horas);
  if (b.tipo === "CREDITO_MANUAL") horas = Math.abs(horas);
  if (b.tipo === "PAGAMENTO" && !/^\d{4}-\d{2}$/.test(b.competencia ?? ""))
    return NextResponse.json({ error: "Pagamento exige a competência da folha (AAAA-MM) em que as horas serão pagas" }, { status: 400 });
  const lancId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "BancoHorasLancamento" (id, funcionarioId, data, horas, tipo, competencia, observacao, usuario) VALUES (?,?,?,?,?,?,?,?)`,
    lancId, id, b.data, Math.round(horas * 100) / 100, b.tipo, b.tipo === "PAGAMENTO" ? b.competencia : null, b.observacao || null, session.name,
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "BancoHoras", entidadeId: lancId, acao: "CRIAR", resumo: `${TIPOS_LANCAMENTO[b.tipo as keyof typeof TIPOS_LANCAMENTO]}: ${horas > 0 ? "+" : ""}${horas.toFixed(2)}h em ${b.data}` });
  return NextResponse.json({ id: lancId }, { status: 201 });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const lancId = req.nextUrl.searchParams.get("lancamentoId");
  if (!lancId) return NextResponse.json({ error: "lancamentoId obrigatório" }, { status: 400 });
  await prisma.$executeRawUnsafe(`DELETE FROM "BancoHorasLancamento" WHERE id = ? AND funcionarioId = ? AND tipo <> 'CREDITO_FOLHA'`, lancId, id);
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "BancoHoras", entidadeId: lancId, acao: "EXCLUIR", resumo: "Lançamento do banco de horas excluído" });
  return NextResponse.json({ ok: true });
}
