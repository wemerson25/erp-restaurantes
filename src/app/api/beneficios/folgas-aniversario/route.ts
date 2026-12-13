import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { computeFolgaAniversario } from "@/lib/folga-aniversario";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const today = new Date();

  // 1. All active employees + 2. All existing folga records — parallel
  const [funcionarios, existing] = await Promise.all([
    prisma.funcionario.findMany({
      where: { status: "ATIVO" },
      select: {
        id: true, nome: true, matricula: true, dataAdmissao: true,
        cargo: { select: { nome: true } },
        restaurante: { select: { nome: true } },
      },
      orderBy: { nome: "asc" },
    }),
    prisma.folgaAniversario.findMany({
      include: { usos: { orderBy: { data: "asc" } } },
    }),
  ]);

  // Index existing records by funcionarioId, then by anoReferencia
  const existingByFuncionario = new Map<string, Map<number, typeof existing[0]>>();
  for (const r of existing) {
    if (!existingByFuncionario.has(r.funcionarioId)) existingByFuncionario.set(r.funcionarioId, new Map());
    existingByFuncionario.get(r.funcionarioId)!.set(r.anoReferencia, r);
  }

  // 3. Build response entirely in memory — no DB writes on GET
  const result = funcionarios.map((f) => {
    const { anosCompletos, proximoAniversario, folgaAtual } = computeFolgaAniversario(
      f.dataAdmissao, existingByFuncionario.get(f.id) ?? new Map(), today,
    );

    return {
      funcionarioId: f.id, nome: f.nome, matricula: f.matricula,
      cargo: f.cargo.nome, restaurante: f.restaurante.nome,
      dataAdmissao: f.dataAdmissao, anosCompletos,
      proximoAniversario,
      folgaAtual,
    };
  });

  return NextResponse.json(result);
}
