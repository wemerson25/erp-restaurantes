import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPortalSession } from "@/lib/portal-auth";
import { computeFolgaAniversario } from "@/lib/folga-aniversario";
import { ensureBeneficioExtraTable } from "@/lib/beneficio-extra-setup";

export async function GET() {
  const session = await getPortalSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureBeneficioExtraTable();

  const [funcionario, registros, extras] = await Promise.all([
    prisma.funcionario.findUnique({
      where: { id: session.id },
      select: { dataAdmissao: true },
    }),
    prisma.folgaAniversario.findMany({
      where: { funcionarioId: session.id },
      include: { usos: { orderBy: { data: "asc" } } },
    }),
    prisma.$queryRawUnsafe<
      { id: string; motivo: string; dataConcessao: string; dataValidade: string | null; dataUso: string | null; status: string }[]
    >(
      `SELECT id, motivo, dataConcessao, dataValidade, dataUso, status
       FROM "FolgaBeneficioExtra" WHERE funcionarioId=? ORDER BY createdAt DESC`,
      session.id,
    ),
  ]);

  if (!funcionario) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  const existingPorAno = new Map(registros.map((r) => [r.anoReferencia, r]));
  const { folgaAtual } = computeFolgaAniversario(funcionario.dataAdmissao, existingPorAno);

  return NextResponse.json({ folgaAniversario: folgaAtual, folgasExtra: extras });
}
