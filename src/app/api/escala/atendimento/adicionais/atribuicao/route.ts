import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureAdicionaisTables } from "@/lib/tarefas-adicionais-db";

// Ajuste manual de uma tarefa adicional: { id, funcionarioId } — fica marcada como manual e é
// preservada quando a semana é redistribuída (enquanto a pessoa continuar na equipe).
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAdicionaisTables();
  const { id, funcionarioId } = await req.json();
  if (typeof id !== "string" || typeof funcionarioId !== "string" || !funcionarioId) {
    return NextResponse.json({ error: "Informe id e funcionarioId" }, { status: 400 });
  }
  const n = await prisma.$executeRawUnsafe(`UPDATE "AtribuicaoTarefaAdicional" SET funcionarioId=?, manual=1 WHERE id=?`, funcionarioId, id);
  if (!n) return NextResponse.json({ error: "Tarefa não encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
