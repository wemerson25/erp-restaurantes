import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureProducaoTables } from "@/lib/producao-setup";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  await ensureProducaoTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    restaurante
      ? `SELECT * FROM "Prato" WHERE restaurante=? ORDER BY categoria, nome`
      : `SELECT * FROM "Prato" ORDER BY categoria, nome`,
    ...(restaurante ? [restaurante] : []),
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureProducaoTables();
  const { nome, categoria = "GERAL", restaurante = "", tempoAlvoMinutos = 0 } = await req.json();

  if (!nome?.trim()) return NextResponse.json({ error: "nome obrigatório" }, { status: 400 });
  if (!restaurante?.trim()) return NextResponse.json({ error: "restaurante obrigatório" }, { status: 400 });

  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Prato" ("id","nome","categoria","restaurante","tempoAlvoMinutos") VALUES (?,?,?,?,?)`,
    id, nome.trim(), categoria, restaurante, Number(tempoAlvoMinutos) || 0,
  );

  return NextResponse.json({ id, ok: true });
}
