import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

function gerarLogin(nome: string): string {
  return nome.split(/\s+/)[0]
    .normalize("NFD").replace(/\p{Mn}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function GET() {
  await ensureComprasTables();
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "Responsavel" WHERE ativo=1 ORDER BY nome ASC`
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { nome, telefone, cargo, senha, permissao, categorias } = await req.json();
  if (!nome) return NextResponse.json({ error: "Nome obrigatório" }, { status: 400 });
  const id = randomUUID();
  const login = gerarLogin(nome);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Responsavel" ("id","nome","telefone","cargo","login","senha","permissao","categorias") VALUES (?,?,?,?,?,?,?,?)`,
    id, nome, telefone ?? "", cargo ?? null, login, senha ?? null, permissao ?? "COMPRAS", categorias ?? null,
  );
  return NextResponse.json({ id }, { status: 201 });
}
