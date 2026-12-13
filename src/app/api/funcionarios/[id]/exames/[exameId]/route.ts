import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureRhExtrasTables } from "@/lib/rh-extras-setup";
import { LABEL_EXAME } from "@/lib/exames";
import { registrarAuditoria } from "@/lib/audit";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; exameId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id, exameId } = await params;
  const b = await req.json() as { tipo: string; dataExame: string; dataValidade?: string; resultado?: string; clinica?: string; medico?: string; observacoes?: string };
  if (!LABEL_EXAME[b.tipo] || !DATA.test(b.dataExame ?? ""))
    return NextResponse.json({ error: "Informe tipo e data do exame" }, { status: 400 });
  await prisma.$executeRawUnsafe(
    `UPDATE "ExameOcupacional" SET tipo=?, dataExame=?, dataValidade=?, resultado=?, clinica=?, medico=?, observacoes=? WHERE id=? AND funcionarioId=?`,
    b.tipo, b.dataExame, b.dataValidade && DATA.test(b.dataValidade) ? b.dataValidade : null,
    b.resultado === "INAPTO" ? "INAPTO" : "APTO", b.clinica || null, b.medico || null, b.observacoes || null, exameId, id,
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "Exame", entidadeId: exameId, acao: "ALTERAR", resumo: `ASO ${LABEL_EXAME[b.tipo]} de ${b.dataExame} alterado` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; exameId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id, exameId } = await params;
  await prisma.$executeRawUnsafe(`DELETE FROM "ExameOcupacional" WHERE id=? AND funcionarioId=?`, exameId, id);
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "Exame", entidadeId: exameId, acao: "EXCLUIR", resumo: "ASO excluído" });
  return NextResponse.json({ ok: true });
}
