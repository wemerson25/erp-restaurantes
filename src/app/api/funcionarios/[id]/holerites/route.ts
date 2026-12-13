import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { randomUUID } from "crypto";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const holerites = await prisma.$queryRawUnsafe<{ id: string; competencia: string; nome: string; mimeType: string; createdAt: string }[]>(
    `SELECT id, competencia, nome, mimeType, createdAt FROM "Holerite" WHERE funcionarioId=? ORDER BY competencia DESC`,
    id,
  );
  return NextResponse.json(holerites);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const { competencia, nome, dados, mimeType } = await req.json();
  if (!competencia || !nome || !dados || !mimeType) {
    return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
  }

  // Replace existing holerite for the same competência
  await prisma.$executeRawUnsafe(`DELETE FROM "Holerite" WHERE funcionarioId=? AND competencia=?`, id, competencia);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Holerite" (id, funcionarioId, competencia, nome, dados, mimeType) VALUES (?,?,?,?,?,?)`,
    randomUUID(), id, competencia, nome, dados, mimeType,
  );
  return NextResponse.json({ ok: true });
}
