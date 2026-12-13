import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCaixaTables } from "@/lib/caixa-setup";

export async function GET(req: NextRequest) {
  await ensureCaixaTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");
  const status = req.nextUrl.searchParams.get("status"); // ABERTA | PAGA
  const mes = req.nextUrl.searchParams.get("mes"); // YYYY-MM, filtra por pagoEm (só faz sentido com status=PAGA)

  const where: string[] = [`a.tipo IN ('SAIDA_NAO_LANCADA','PENDENCIA')`];
  const values: unknown[] = [];
  if (restaurante) { where.push(`a.restaurante=?`); values.push(restaurante); }
  if (status) { where.push(`a.status=?`); values.push(status); }
  if (mes) { where.push(`strftime('%Y-%m', a.pagoEm)=?`); values.push(mes); }

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `
    SELECT a.*, c.data as conferenciaData, c.turno as conferenciaTurno
    FROM "ApontamentoCaixa" a
    LEFT JOIN "ConferenciaCaixa" c ON c.id = a.conferenciaCaixaId
    WHERE ${where.join(" AND ")}
    ORDER BY a.status ASC, a.createdAt DESC
    `,
    ...values,
  );
  return NextResponse.json(rows);
}
