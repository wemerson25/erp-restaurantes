import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPortalSession } from "@/lib/portal-auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";

export async function GET() {
  const session = await getPortalSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const holerites = await prisma.$queryRawUnsafe<{ id: string; competencia: string; nome: string; mimeType: string; createdAt: string }[]>(
    `SELECT id, competencia, nome, mimeType, createdAt FROM "Holerite" WHERE funcionarioId=? ORDER BY competencia DESC`,
    session.id,
  );
  return NextResponse.json(holerites);
}
