import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureProducaoTables } from "@/lib/producao-setup";
import { randomUUID } from "crypto";

// SQLite's CURRENT_TIMESTAMP (usado no INSERT/PATCH "ao vivo") grava como texto no formato
// "YYYY-MM-DD HH:MM:SS" (UTC, sem milissegundos, sem 'Z'). Se um insert manual gravar
// "YYYY-MM-DDTHH:MM:SS.sssZ" (Date#toISOString) na mesma coluna, os dois formatos convivem
// como TEXT e o ORDER BY compara byte a byte — 'T' > ' ' quebra a ordenação cronológica
// entre linhas retroativas e linhas do fluxo normal. Formatar igual ao CURRENT_TIMESTAMP
// evita isso.
function toSqliteUtc(date: Date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

export async function GET(req: NextRequest) {
  await ensureProducaoTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");
  const status = req.nextUrl.searchParams.get("status");
  const pratoId = req.nextUrl.searchParams.get("pratoId");
  const desde = req.nextUrl.searchParams.get("desde"); // ISO date, filtra por inicio >= desde
  const ate = req.nextUrl.searchParams.get("ate"); // ISO date, filtra por inicio <= ate
  const limitParam = req.nextUrl.searchParams.get("limit");
  const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 0, 0), 300) : null;

  const where: string[] = [];
  const values: unknown[] = [];
  if (restaurante) { where.push(`r.restaurante=?`); values.push(restaurante); }
  if (status) { where.push(`r.status=?`); values.push(status); }
  if (pratoId) { where.push(`r.pratoId=?`); values.push(pratoId); }
  if (desde) { where.push(`r.inicio>=?`); values.push(desde); }
  if (ate) { where.push(`r.inicio<=?`); values.push(ate); }

  const sql = `
    SELECT r.*, p.nome as pratoNome, p.categoria as pratoCategoria, p.tempoAlvoMinutos
    FROM "RegistroTempoPrato" r
    JOIN "Prato" p ON p.id = r.pratoId
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY r.inicio DESC
    ${limit ? `LIMIT ${limit}` : ""}
  `;

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(sql, ...values);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  await ensureProducaoTables();
  const { pratoId, restaurante = "", responsavel = null, mesa = null, inicio, fim } = await req.json();

  if (!pratoId) return NextResponse.json({ error: "pratoId obrigatório" }, { status: 400 });

  const id = randomUUID();
  const mesaTrim = typeof mesa === "string" && mesa.trim() ? mesa.trim() : null;

  // Lançamento retroativo: prato já pronto, início e término informados manualmente —
  // entra direto como CONCLUIDO. inicio/fim vêm como ISO UTC (conversão de fuso já feita
  // no cliente, a partir dos campos datetime-local).
  if (inicio && fim) {
    const inicioDate = new Date(inicio);
    const fimDate = new Date(fim);
    if (isNaN(inicioDate.getTime()) || isNaN(fimDate.getTime())) {
      return NextResponse.json({ error: "Horários inválidos" }, { status: 400 });
    }
    if (fimDate.getTime() <= inicioDate.getTime()) {
      return NextResponse.json({ error: "Término deve ser depois do início" }, { status: 400 });
    }
    const TOLERANCIA_MS = 5 * 60 * 1000; // tolera pequeno desvio de relógio do cliente
    if (fimDate.getTime() > Date.now() + TOLERANCIA_MS) {
      return NextResponse.json({ error: "Término não pode ser no futuro" }, { status: 400 });
    }
    const tempoMinutos = (fimDate.getTime() - inicioDate.getTime()) / 60000;

    await prisma.$executeRawUnsafe(
      `INSERT INTO "RegistroTempoPrato" ("id","pratoId","restaurante","responsavel","mesa","inicio","fim","tempoMinutos","status")
       VALUES (?,?,?,?,?,?,?,?,'CONCLUIDO')`,
      id, pratoId, restaurante, responsavel, mesaTrim, toSqliteUtc(inicioDate), toSqliteUtc(fimDate), tempoMinutos,
    );

    return NextResponse.json({ id, ok: true });
  }

  await prisma.$executeRawUnsafe(
    `INSERT INTO "RegistroTempoPrato" ("id","pratoId","restaurante","responsavel","mesa") VALUES (?,?,?,?,?)`,
    id, pratoId, restaurante, responsavel, mesaTrim,
  );

  return NextResponse.json({ id, ok: true });
}
