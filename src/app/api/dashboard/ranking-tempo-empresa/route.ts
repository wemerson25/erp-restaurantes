import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// GET /api/dashboard/ranking-tempo-empresa?restauranteId=X   → omitido = todas as lojas (Geral)
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const restauranteId = searchParams.get("restauranteId");

  const funcionarios = await prisma.funcionario.findMany({
    where: { status: "ATIVO", ...(restauranteId ? { restauranteId } : {}) },
    select: { id: true, nome: true, matricula: true, dataAdmissao: true, restaurante: { select: { nome: true } } },
    orderBy: { dataAdmissao: "asc" },
    take: 10,
  });

  const hoje = Date.now();
  const ranking = funcionarios.map((f) => ({
    funcionarioId: f.id,
    nome: f.nome,
    matricula: f.matricula,
    restaurante: f.restaurante.nome,
    count: Math.floor((hoje - new Date(f.dataAdmissao).getTime()) / 86400000),
  }));

  return NextResponse.json({ ranking });
}
