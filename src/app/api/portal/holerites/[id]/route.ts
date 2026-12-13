import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPortalSession } from "@/lib/portal-auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPortalSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const rows = await prisma.$queryRawUnsafe<{ funcionarioId: string; nome: string; dados: string; mimeType: string }[]>(
    `SELECT funcionarioId, nome, dados, mimeType FROM "Holerite" WHERE id=? LIMIT 1`,
    id,
  );
  const holerite = rows[0];
  if (!holerite) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  if (holerite.funcionarioId !== session.id) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  const buffer = Buffer.from(holerite.dados.replace(/^data:[^;]+;base64,/, ""), "base64");
  return new Response(buffer, {
    headers: {
      "Content-Type": holerite.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(holerite.nome)}"`,
    },
  });
}
