import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getAniversarioConfig, updateAniversarioConfig } from "@/lib/aniversario-notif-config";
import { ensureGestorTable } from "@/lib/gestor-setup";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  await ensureGestorTable();
  const [config, gestores] = await Promise.all([
    getAniversarioConfig(),
    prisma.$queryRawUnsafe<{ id: string; nome: string; ativo: number }[]>(
      `SELECT id, nome, ativo FROM "Gestor" ORDER BY nome ASC`,
    ),
  ]);

  return NextResponse.json({
    config,
    gestores: gestores.map((g) => ({ ...g, ativo: g.ativo === 1 })),
  });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const body = await req.json() as Partial<{
    ativo: boolean; horaDisparo: string;
    templateGestores: string; templateColaborador: string;
    enviarColaborador: boolean; gestorIds: string[];
  }>;

  await updateAniversarioConfig(body);
  return NextResponse.json({ ok: true });
}
