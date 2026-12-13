import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

export async function GET() {
  await ensureComprasTables();
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "Fornecedor" ORDER BY ordem, nome`,
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { nome } = await req.json();
  const nomeFmt = String(nome ?? "").trim().toUpperCase();
  if (!nomeFmt) return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });

  const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "Fornecedor" WHERE UPPER(nome)=?`, nomeFmt,
  );
  if (existing.length > 0) {
    return NextResponse.json({ error: "Já existe um fornecedor/categoria com esse nome" }, { status: 409 });
  }

  const maxOrdem = await prisma.$queryRawUnsafe<{ m: number | null }[]>(
    `SELECT MAX(ordem) as m FROM "Fornecedor"`,
  );
  const ordem = (maxOrdem[0]?.m ?? 0) + 1;

  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Fornecedor" ("id","nome","ordem") VALUES (?,?,?)`,
    id, nomeFmt, ordem,
  );

  return NextResponse.json({ id, nome: nomeFmt, ativo: 1, ordem }, { status: 201 });
}
