import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureAdvertenciaColumns } from "@/lib/advertencia-setup";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAdvertenciaColumns();

  const { id } = await params;
  try {
    const advertencia = await prisma.advertencia.findUnique({ where: { id }, select: { documento: true } });
    if (!advertencia?.documento) return NextResponse.json({ error: "Sem documento" }, { status: 404 });
    const { nome, tipo, dados } = JSON.parse(advertencia.documento) as { nome: string; tipo: string; dados: string };
    const buffer = Buffer.from(dados, "base64");
    return new Response(buffer, {
      headers: {
        "Content-Type": tipo,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Erro ao buscar documento", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
