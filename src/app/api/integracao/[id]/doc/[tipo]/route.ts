import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; tipo: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id, tipo } = await params;
  const rows = await prisma.$queryRawUnsafe<{ nome: string; dados: string; mimeType: string }[]>(
    `SELECT nome, dados, mimeType FROM "IntegracaoDoc" WHERE integracaoId=? AND tipo=? LIMIT 1`, id, tipo,
  );

  const doc = rows[0];
  if (!doc) return NextResponse.json({ error: "Documento não encontrado" }, { status: 404 });

  const buffer = Buffer.from(doc.dados.replace(/^data:[^;]+;base64,/, ""), "base64");
  return new Response(buffer, {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(doc.nome)}"`,
    },
  });
}
