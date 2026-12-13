import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { getSemanaRef } from "@/lib/calculos-estoque";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  await ensureComprasTables();
  const semana = req.nextUrl.searchParams.get("semana") ?? getSemanaRef();
  // restaurante ausente na query = todas as lojas (usado pela aba Depósito, que precisa comparar entre lojas)
  const temRestaurante = req.nextUrl.searchParams.has("restaurante");
  const restaurante = req.nextUrl.searchParams.get("restaurante") ?? "";

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    temRestaurante
      ? `SELECT * FROM "ContagemSemanal" WHERE semanaRef=? AND restaurante=?`
      : `SELECT * FROM "ContagemSemanal" WHERE semanaRef=?`,
    ...(temRestaurante ? [semana, restaurante] : [semana]),
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { produtoId, semanaRef, restaurante = "", qtdContada, qtdDeposito = 0, responsavel = null, naoPrecisa } = await req.json();

  if (!produtoId) return NextResponse.json({ error: "produtoId obrigatório" }, { status: 400 });
  const semana = semanaRef ?? getSemanaRef();

  const existing = await prisma.$queryRawUnsafe<{ id: string; naoPrecisa: number }[]>(
    `SELECT id, naoPrecisa FROM "ContagemSemanal" WHERE produtoId=? AND semanaRef=? AND restaurante=?`,
    produtoId, semana, restaurante,
  );

  // naoPrecisa é opcional na requisição (ex: ao só editar qtd); quando omitido, preserva o valor já salvo
  const naoPrecisaFlag = naoPrecisa !== undefined ? (naoPrecisa ? 1 : 0) : existing[0]?.naoPrecisa ?? 0;

  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE "ContagemSemanal" SET qtdContada=?, qtdDeposito=?, responsavel=?, naoPrecisa=?, contadoEm=CURRENT_TIMESTAMP WHERE id=?`,
      qtdContada ?? 0, qtdDeposito, responsavel, naoPrecisaFlag, existing[0].id,
    );
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ContagemSemanal" ("id","produtoId","semanaRef","restaurante","qtdContada","qtdDeposito","responsavel","naoPrecisa")
       VALUES (?,?,?,?,?,?,?,?)`,
      randomUUID(), produtoId, semana, restaurante, qtdContada ?? 0, qtdDeposito, responsavel, naoPrecisaFlag,
    );
  }

  return NextResponse.json({ ok: true });
}
