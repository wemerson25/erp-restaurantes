import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureLimpezaTables } from "@/lib/limpeza-setup";

// Ajuste manual de uma tarefa: { id, funcionarioId } — fica marcada como manual e é
// preservada quando o dia é redistribuído (enquanto a pessoa continuar na equipe).
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureLimpezaTables();
  const { id, funcionarioId } = await req.json();
  if (typeof id !== "string" || typeof funcionarioId !== "string" || !funcionarioId) {
    return NextResponse.json({ error: "Informe id e funcionarioId" }, { status: 400 });
  }
  const n = await prisma.$executeRawUnsafe(`UPDATE "AtribuicaoLimpeza" SET funcionarioId=?, manual=1 WHERE id=?`, funcionarioId, id);
  if (!n) return NextResponse.json({ error: "Tarefa não encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
