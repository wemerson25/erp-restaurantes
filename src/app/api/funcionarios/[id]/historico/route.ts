import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureRhExtrasTables } from "@/lib/rh-extras-setup";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const limit = Math.max(1, Math.min(500, Number(req.nextUrl.searchParams.get("limit")) || 100));
  return NextResponse.json(await prisma.$queryRawUnsafe(
    `SELECT id, data, usuario, entidade, acao, resumo FROM "AuditLog" WHERE funcionarioId = ? ORDER BY data DESC LIMIT ${limit}`, id,
  ));
}
