import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCaixaTables } from "@/lib/caixa-setup";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  await ensureCaixaTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");
  const somenteAtivas = req.nextUrl.searchParams.get("ativas") === "1";

  const where: string[] = [];
  const values: unknown[] = [];
  if (restaurante) { where.push(`restaurante=?`); values.push(restaurante); }
  if (somenteAtivas) { where.push(`ativo=1`); }

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "MaquinaCartao" ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY apelido, sn`,
    ...values,
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureCaixaTables();
  const { restaurante, sn, apelido } = await req.json();

  if (!restaurante || !sn) {
    return NextResponse.json({ error: "restaurante e SN são obrigatórios" }, { status: 400 });
  }

  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "MaquinaCartao" ("id","restaurante","sn","apelido") VALUES (?,?,?,?)`,
    id, restaurante, sn, apelido ?? null,
  );

  return NextResponse.json({ id, ok: true });
}
