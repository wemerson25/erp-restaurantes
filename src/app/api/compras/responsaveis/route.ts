import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

export async function GET() {
  await ensureComprasTables();
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "Responsavel" WHERE ativo=1 ORDER BY nome ASC`
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { nome, telefone, cargo } = await req.json();
  if (!nome) return NextResponse.json({ error: "Nome obrigatório" }, { status: 400 });
  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Responsavel" ("id","nome","telefone","cargo") VALUES (?,?,?,?)`,
    id, nome, telefone ?? "", cargo ?? null,
  );
  return NextResponse.json({ id }, { status: 201 });
}
