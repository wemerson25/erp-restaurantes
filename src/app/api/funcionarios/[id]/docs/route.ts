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
  const docs = await prisma.$queryRawUnsafe<{ id: string; tipo: string; nome: string; mimeType: string; createdAt: string }[]>(
    `SELECT id, tipo, nome, mimeType, createdAt FROM "FuncionarioDoc" WHERE funcionarioId=? ORDER BY createdAt ASC`,
    id,
  );
  return NextResponse.json(docs);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const { tipo, nome, dados, mimeType } = await req.json();

  // Replace existing doc of same tipo
  await prisma.$executeRawUnsafe(`DELETE FROM "FuncionarioDoc" WHERE funcionarioId=? AND tipo=?`, id, tipo);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "FuncionarioDoc" (id, funcionarioId, tipo, nome, dados, mimeType) VALUES (?,?,?,?,?,?)`,
    randomUUID(), id, tipo, nome, dados, mimeType,
  );
  return NextResponse.json({ ok: true });
}
