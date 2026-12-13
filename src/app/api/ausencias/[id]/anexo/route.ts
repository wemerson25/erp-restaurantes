import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  try {
    const rows = await prisma.$queryRawUnsafe<{ anexo: string | null }[]>(
      `SELECT anexo FROM "Ausencia" WHERE id = ?`, id
    );
    const anexoStr = rows[0]?.anexo;
    if (!anexoStr) return NextResponse.json({ error: "Sem anexo" }, { status: 404 });
    const { nome, tipo, dados } = JSON.parse(anexoStr) as { nome: string; tipo: string; dados: string };
    const buffer = Buffer.from(dados, "base64");
    return new Response(buffer, {
      headers: {
        "Content-Type": tipo,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao buscar anexo", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
