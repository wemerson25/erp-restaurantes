import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getRestauranteAtendimento, getTarefas } from "@/lib/limpeza-setup";

// Pesos das tarefas: { pesos: { SALAO2: 3, SALAO1: 2, ... } } — valem para as próximas
// distribuições (as já feitas guardam o peso da época no histórico).
export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const rest = await getRestauranteAtendimento();
  if (!rest) return NextResponse.json({ error: "Restaurante não encontrado" }, { status: 404 });
  const { pesos } = await req.json();
  const tarefas = await getTarefas(rest.id);
  for (const t of tarefas) {
    const p = Number(pesos?.[t.codigo]);
    if (Number.isFinite(p) && p > 0 && p <= 10) {
      await prisma.$executeRawUnsafe(
        `UPDATE "TarefaLimpeza" SET peso=?, updatedAt=CURRENT_TIMESTAMP WHERE restauranteId=? AND codigo=?`,
        Math.round(p * 10) / 10, rest.id, t.codigo,
      );
    }
  }
  return NextResponse.json({ tarefas: await getTarefas(rest.id) });
}
