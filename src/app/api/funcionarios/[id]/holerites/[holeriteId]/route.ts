import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; holeriteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { holeriteId } = await params;
  const rows = await prisma.$queryRawUnsafe<{ nome: string; dados: string; mimeType: string }[]>(
    `SELECT nome, dados, mimeType FROM "Holerite" WHERE id=? LIMIT 1`,
    holeriteId,
  );
  const holerite = rows[0];
  if (!holerite) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  const buffer = Buffer.from(holerite.dados.replace(/^data:[^;]+;base64,/, ""), "base64");
  return new Response(buffer, {
    headers: {
      "Content-Type": holerite.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(holerite.nome)}"`,
    },
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; holeriteId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { holeriteId } = await params;
  await prisma.$executeRawUnsafe(`DELETE FROM "Holerite" WHERE id=?`, holeriteId);
  return NextResponse.json({ ok: true });
}
