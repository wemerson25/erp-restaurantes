import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; componenteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { componenteId } = await params;
  const body = await req.json() as { valor: string | number; observacoes?: string };

  const valor = parseFloat(String(body.valor));
  if (!Number.isFinite(valor) || valor <= 0) {
    return NextResponse.json({ error: "Valor inválido" }, { status: 400 });
  }

  const componente = await prisma.componenteSalarial.update({
    where: { id: componenteId },
    data: { valor, observacoes: body.observacoes || null },
  });
  return NextResponse.json(componente);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; componenteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { componenteId } = await params;
  await prisma.componenteSalarial.update({ where: { id: componenteId }, data: { ativo: false } });
  return NextResponse.json({ ok: true });
}
