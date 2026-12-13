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

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const horarios = await prisma.horarioTrabalho.findMany({
    include: { dias: { orderBy: { diaSemana: "asc" } }, _count: { select: { funcionarios: true } } },
    orderBy: { nome: "asc" },
  });
  return NextResponse.json(horarios);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const body = await req.json() as { nome: string; descricao?: string; dias: DiaInput[] };
  if (!body.nome || !body.dias?.length) {
    return NextResponse.json({ error: "Nome e dias são obrigatórios" }, { status: 400 });
  }

  const horario = await prisma.horarioTrabalho.create({
    data: {
      nome: body.nome,
      descricao: body.descricao ?? null,
      dias: { create: body.dias },
    },
    include: { dias: { orderBy: { diaSemana: "asc" } } },
  });
  return NextResponse.json(horario, { status: 201 });
}
