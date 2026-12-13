import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureEscalaTables } from "@/lib/escala-setup";

// Turno fixo do colaborador na escala semanal: POST { funcionarioId, turno: ALMOCO|JANTAR|INTEGRAL }
const TURNOS = ["ALMOCO", "JANTAR", "INTEGRAL"];

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  try {
    await ensureEscalaTables();
    const { funcionarioId, turno } = await req.json();
    if (typeof funcionarioId !== "string" || !TURNOS.includes(turno)) {
      return NextResponse.json({ error: "Informe funcionarioId e turno (ALMOCO, JANTAR ou INTEGRAL)" }, { status: 400 });
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO "FuncionarioTurnoPadrao" (funcionarioId, turno, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(funcionarioId) DO UPDATE SET turno=excluded.turno, updatedAt=CURRENT_TIMESTAMP`,
      funcionarioId, turno,
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao salvar turno", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
