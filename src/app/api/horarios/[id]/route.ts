import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensurePontoColumns } from "@/lib/ponto-setup";

type DiaInput = {
  diaSemana: number;
  entrada1?: string | null; saida1?: string | null;
  entrada2?: string | null; saida2?: string | null;
  entrada3?: string | null; saida3?: string | null;
  cargaMinutos: number;
};

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();
  const { id } = await params;

  const body = await req.json() as { nome: string; descricao?: string; dias: DiaInput[] };
  if (!body.nome || !body.dias?.length) {
    return NextResponse.json({ error: "Nome e dias são obrigatórios" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.horarioTrabalho.update({ where: { id }, data: { nome: body.nome, descricao: body.descricao ?? null } }),
    prisma.horarioTrabalhoDia.deleteMany({ where: { horarioId: id } }),
    prisma.horarioTrabalhoDia.createMany({ data: body.dias.map((d) => ({ ...d, horarioId: id })) }),
  ]);

  const horario = await prisma.horarioTrabalho.findUnique({
    where: { id },
    include: { dias: { orderBy: { diaSemana: "asc" } } },
  });
  return NextResponse.json(horario);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();
  const { id } = await params;

  const vinculados = await prisma.funcionario.count({ where: { horarioTrabalhoId: id } });
  if (vinculados > 0) {
    return NextResponse.json(
      { error: `Não é possível excluir: ${vinculados} funcionário${vinculados > 1 ? "s" : ""} vinculado${vinculados > 1 ? "s" : ""} a este horário.` },
      { status: 409 },
    );
  }

  await prisma.horarioTrabalho.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
