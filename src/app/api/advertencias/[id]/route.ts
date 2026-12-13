import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureAdvertenciaColumns } from "@/lib/advertencia-setup";
import { registrarAuditoria } from "@/lib/audit";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAdvertenciaColumns();

  const { id } = await params;
  try {
    const data = await req.json();
    const update: Record<string, unknown> = {};
    if (data.tipo)                update.tipo     = data.tipo;
    if (data.motivo !== undefined) update.motivo  = data.motivo || null;
    if (data.descricao !== undefined) update.descricao = data.descricao || "";
    if (data.data)                update.data     = new Date(data.data);
    if (data.documento === "REMOVER") update.documento = null;
    else if (data.documento)      update.documento = data.documento;

    const advertencia = await prisma.advertencia.update({
      where: { id },
      data: update,
      include: { funcionario: { select: { nome: true, matricula: true } } },
    });

    const { documento, ...resto } = advertencia;
    await registrarAuditoria({ usuario: session.name, funcionarioId: advertencia.funcionarioId, entidade: "Advertencia", entidadeId: id, acao: "ALTERAR", resumo: `${advertencia.tipo}: ${advertencia.motivo}` });
    return NextResponse.json({ ...resto, temDocumento: !!documento });
  } catch (e) {
    return NextResponse.json(
      { error: "Erro ao atualizar advertência", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const excluida = await prisma.advertencia.delete({ where: { id } });
  await registrarAuditoria({ usuario: session.name, funcionarioId: excluida.funcionarioId, entidade: "Advertencia", entidadeId: id, acao: "EXCLUIR", resumo: `${excluida.tipo}: ${excluida.motivo} — excluída` });
  return NextResponse.json({ ok: true });
}
