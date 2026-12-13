import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFeriasColumns } from "@/lib/ferias-setup";
import { registrarAuditoria } from "@/lib/audit";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFeriasColumns();

  const { id } = await params;
  const data = await req.json();

  const update: Record<string, unknown> = {};
  if (data.status) update.status = data.status;
  if (data.observacoes !== undefined) update.observacoes = data.observacoes;
  if (data.diasVendidos !== undefined) update.diasVendidos = Math.max(0, Number(data.diasVendidos) || 0);
  if (data.periodoReferencia !== undefined) update.periodoReferencia = Number(data.periodoReferencia) > 0 ? Number(data.periodoReferencia) : null;
  if (data.dataInicio) {
    const dataInicio = new Date(data.dataInicio);
    const dataFim = new Date(data.dataFim);
    const diasCorridos = Math.ceil((dataFim.getTime() - dataInicio.getTime()) / 86400000) + 1;
    update.dataInicio = dataInicio;
    update.dataFim = dataFim;
    update.diasCorridos = diasCorridos;
    if (data.diasVendidos !== undefined) {
      update.diasVendidos = Math.max(0, Math.min(10, 30 - diasCorridos, Number(data.diasVendidos) || 0));
    }
  }

  const ferias = await prisma.ferias.update({
    where: { id },
    data: update,
    include: { funcionario: { select: { nome: true, matricula: true } } },
  });

  await registrarAuditoria({ usuario: session.name, funcionarioId: ferias.funcionarioId, entidade: "Ferias", entidadeId: id, acao: "ALTERAR", resumo: `Férias alteradas: ${ferias.dataInicio.toISOString().slice(0, 10)} a ${ferias.dataFim.toISOString().slice(0, 10)} (${ferias.status})` });
  return NextResponse.json(ferias);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFeriasColumns();

  const { id } = await params;
  const ferias = await prisma.ferias.findUnique({ where: { id }, select: { status: true, funcionarioId: true } });
  await prisma.ferias.delete({ where: { id } });
  if (ferias) await registrarAuditoria({ usuario: session.name, funcionarioId: ferias.funcionarioId, entidade: "Ferias", entidadeId: id, acao: "EXCLUIR", resumo: `Férias excluídas (status ${ferias.status})` });

  // Férias em andamento cancelada: reverte o status do funcionário na hora, sem esperar o cron do dia seguinte
  if (ferias?.status === "EM_ANDAMENTO") {
    await prisma.funcionario.updateMany({
      where: { id: ferias.funcionarioId, status: "FERIAS" },
      data: { status: "ATIVO" },
    });
  }

  return NextResponse.json({ ok: true });
}
