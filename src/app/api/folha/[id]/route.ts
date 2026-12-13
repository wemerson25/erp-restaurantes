import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { registrarAuditoria } from "@/lib/audit";
import { removerCreditoFolha } from "@/lib/banco-horas";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id } = await params;
  const { status } = await req.json();
  const folha = await prisma.folhaPagamento.update({ where: { id }, data: { status } });
  await registrarAuditoria({ usuario: session.name, funcionarioId: folha.funcionarioId, entidade: "Folha", entidadeId: id, acao: "STATUS", resumo: `Folha ${folha.tipo} ${folha.competencia} → ${status}` });
  return NextResponse.json(folha);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id } = await params;
  const folha = await prisma.folhaPagamento.delete({ where: { id } });
  // folha mensal excluída: o crédito de banco de horas daquela competência sai junto (volta ao gerar de novo)
  if (folha.tipo === "MENSAL") await removerCreditoFolha(folha.funcionarioId, folha.competencia);
  await registrarAuditoria({ usuario: session.name, funcionarioId: folha.funcionarioId, entidade: "Folha", entidadeId: id, acao: "EXCLUIR", resumo: `Folha ${folha.tipo} ${folha.competencia} excluída (líquido R$ ${folha.salarioLiquido.toFixed(2)})` });
  return NextResponse.json({ ok: true });
}
