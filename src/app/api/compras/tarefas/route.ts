import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

export async function GET() {
  await ensureComprasTables();
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "Tarefa" WHERE status != 'CANCELADA' ORDER BY createdAt DESC`
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { titulo, descricao, prioridade, responsavelId, responsavelNome, categoria, prazo } = await req.json();
  if (!titulo) return NextResponse.json({ error: "Título obrigatório" }, { status: 400 });
  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Tarefa" ("id","titulo","descricao","prioridade","responsavelId","responsavelNome","categoria","prazo")
     VALUES (?,?,?,?,?,?,?,?)`,
    id, titulo, descricao ?? "", prioridade ?? "MEDIA",
    responsavelId ?? null, responsavelNome ?? null, categoria ?? null, prazo ?? null,
  );
  return NextResponse.json({ id }, { status: 201 });
}
