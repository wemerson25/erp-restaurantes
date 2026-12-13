import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { getRubrica } from "@/lib/rubricas-salariais";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const componentes = await prisma.componenteSalarial.findMany({
    where: { funcionarioId: id, ativo: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(componentes);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const body = await req.json() as { tipo: string; valor: string | number; observacoes?: string };

  const rubrica = getRubrica(body.tipo);
  if (!rubrica) return NextResponse.json({ error: "Tipo de rubrica inválido" }, { status: 400 });

  const valor = parseFloat(String(body.valor));
  if (!Number.isFinite(valor) || valor <= 0) {
    return NextResponse.json({ error: "Valor inválido" }, { status: 400 });
  }

  const componente = await prisma.componenteSalarial.create({
    data: {
      funcionarioId: id,
      tipo: rubrica.tipo,
      natureza: rubrica.natureza,
      valor,
      observacoes: body.observacoes || null,
    },
  });
  return NextResponse.json(componente, { status: 201 });
}
