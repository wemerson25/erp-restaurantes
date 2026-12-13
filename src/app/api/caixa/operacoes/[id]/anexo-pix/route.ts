import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await prisma.$queryRawUnsafe<{ anexoPix: string | null }[]>(
    `SELECT anexoPix FROM "OperacaoCaixa" WHERE id=?`, id,
  );
  const anexoStr = rows[0]?.anexoPix;
  if (!anexoStr) return NextResponse.json({ error: "Sem anexo" }, { status: 404 });

  try {
    const { nome, mimeType, dados } = JSON.parse(anexoStr) as { nome: string; mimeType: string; dados: string };
    const buffer = Buffer.from(dados, "base64");
    return new Response(buffer, {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(nome)}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch {
    return NextResponse.json({ error: "Anexo inválido" }, { status: 500 });
  }
}
