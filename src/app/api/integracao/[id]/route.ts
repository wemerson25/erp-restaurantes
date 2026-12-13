import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const [intRows, docs] = await Promise.all([
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "Integracao" WHERE id=?`, id),
    prisma.$queryRawUnsafe<{ id: string; tipo: string; nome: string; mimeType: string }[]>(
      `SELECT id, tipo, nome, mimeType FROM "IntegracaoDoc" WHERE integracaoId=? ORDER BY createdAt ASC`, id,
    ),
  ]);

  if (!intRows[0]) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  return NextResponse.json({ ...intRows[0], docs });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const { status } = await req.json();
  await prisma.$executeRawUnsafe(`UPDATE "Integracao" SET status=? WHERE id=?`, status, id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  await prisma.$executeRawUnsafe(`UPDATE "Integracao" SET status='EXCLUIDO' WHERE id=?`, id);
  return NextResponse.json({ ok: true });
}
