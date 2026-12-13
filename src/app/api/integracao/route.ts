import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const rows = await prisma.$queryRawUnsafe<{
    id: string; dataNascimento: string; celular: string; email: string;
    pis: string; temDependente: number; cpfDependente: string | null;
    status: string; createdAt: string; docCount: number;
  }[]>(
    `SELECT i.*, COUNT(d.id) as docCount
     FROM "Integracao" i
     LEFT JOIN "IntegracaoDoc" d ON d.integracaoId = i.id
     WHERE i.status != 'EXCLUIDO'
     GROUP BY i.id
     ORDER BY i.createdAt DESC`,
  );

  return NextResponse.json(rows);
}
