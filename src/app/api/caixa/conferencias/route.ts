import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCaixaTables } from "@/lib/caixa-setup";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  await ensureCaixaTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");
  const data = req.nextUrl.searchParams.get("data");
  const status = req.nextUrl.searchParams.get("status");
  const turno = req.nextUrl.searchParams.get("turno");

  const where: string[] = [];
  const values: unknown[] = [];
  if (restaurante) { where.push(`restaurante=?`); values.push(restaurante); }
  if (data) { where.push(`data=?`); values.push(data); }
  if (status) { where.push(`status=?`); values.push(status); }
  if (turno) { where.push(`turno=?`); values.push(turno); }

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "ConferenciaCaixa" ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY data DESC, turno DESC`,
    ...values,
  );
  return NextResponse.json(rows);
}

type ContagemInput = {
  momento: string; local: string; moedasGuardadas?: number;
  notas200?: number; notas100?: number; notas50?: number; notas20?: number; notas10?: number; notas5?: number; notas2?: number;
  moedas1?: number; moedas050?: number; moedas025?: number; moedas010?: number; moedas005?: number;
};
type ApontamentoInput = { momento: string; tipo: string; descricao?: string; responsavel?: string; data?: string; valor?: number };

export async function POST(req: NextRequest) {
  await ensureCaixaTables();
  const body = await req.json();
  const { restaurante, data, turno, responsavelAbertura, contagens = [], apontamentos = [] } = body as {
    restaurante?: string; data?: string; turno?: string; responsavelAbertura?: string;
    contagens?: ContagemInput[]; apontamentos?: ApontamentoInput[];
  };

  if (!restaurante || !data || !turno) {
    return NextResponse.json({ error: "restaurante, data e turno são obrigatórios" }, { status: 400 });
  }
  if (turno !== "ALMOCO" && turno !== "JANTAR") {
    return NextResponse.json({ error: "turno inválido" }, { status: 400 });
  }

  const existente = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "ConferenciaCaixa" WHERE restaurante=? AND data=? AND turno=?`,
    restaurante, data, turno,
  );
  if (existente.length > 0) {
    return NextResponse.json({ error: "Já existe uma conferência para esse restaurante/data/turno", id: existente[0].id }, { status: 409 });
  }

  // Motivo (descrição) é obrigatório em qualquer saída não lançada / pendência preenchida —
  // linhas totalmente em branco (nem descrição nem valor) seguem sendo ignoradas em silêncio.
  for (const a of apontamentos) {
    if (!a.descricao && !a.valor) continue;
    if (!a.descricao?.trim()) return NextResponse.json({ error: "Motivo é obrigatório em saída não lançada / devendo" }, { status: 400 });
  }

  // Não existe mais "saldo de carteira" digitado — o valor inicial do caixa vem inteiro da
  // contagem de cédulas/moedas (registrada logo abaixo, em ContagemCedulasCaixa).
  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ConferenciaCaixa" ("id","restaurante","data","turno","responsavelAbertura")
     VALUES (?,?,?,?,?)`,
    id, restaurante, data, turno, responsavelAbertura ?? null,
  );

  for (const c of contagens) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ContagemCedulasCaixa"
         ("id","conferenciaCaixaId","momento","local","moedasGuardadas",
          "notas200","notas100","notas50","notas20","notas10","notas5","notas2",
          "moedas1","moedas050","moedas025","moedas010","moedas005")
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), id, c.momento, c.local, c.moedasGuardadas ?? 0,
      c.notas200 ?? 0, c.notas100 ?? 0, c.notas50 ?? 0, c.notas20 ?? 0, c.notas10 ?? 0, c.notas5 ?? 0, c.notas2 ?? 0,
      c.moedas1 ?? 0, c.moedas050 ?? 0, c.moedas025 ?? 0, c.moedas010 ?? 0, c.moedas005 ?? 0,
    );
  }

  for (const a of apontamentos) {
    if (!a.descricao && !a.valor) continue;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ApontamentoCaixa" ("id","conferenciaCaixaId","restaurante","momento","tipo","descricao","responsavel","data","valor")
       VALUES (?,?,?,?,?,?,?,?,?)`,
      randomUUID(), id, restaurante, a.momento, a.tipo, a.descricao ?? null, a.responsavel ?? null, a.data ?? null, a.valor ?? 0,
    );
  }

  return NextResponse.json({ id, ok: true });
}
