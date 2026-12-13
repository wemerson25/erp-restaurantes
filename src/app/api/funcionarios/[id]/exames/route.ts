import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureRhExtrasTables } from "@/lib/rh-extras-setup";
import { validadePadrao, LABEL_EXAME } from "@/lib/exames";
import { registrarAuditoria } from "@/lib/audit";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const rows = await prisma.$queryRawUnsafe(
    `SELECT * FROM "ExameOcupacional" WHERE funcionarioId = ? ORDER BY dataExame DESC`, id,
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const b = await req.json() as { tipo: string; dataExame: string; dataValidade?: string; resultado?: string; clinica?: string; medico?: string; observacoes?: string };
  if (!LABEL_EXAME[b.tipo] || !DATA.test(b.dataExame ?? ""))
    return NextResponse.json({ error: "Informe tipo e data do exame" }, { status: 400 });
  const validade = b.dataValidade && DATA.test(b.dataValidade) ? b.dataValidade : validadePadrao(b.tipo, b.dataExame);
  const exameId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ExameOcupacional" (id, funcionarioId, tipo, dataExame, dataValidade, resultado, clinica, medico, observacoes) VALUES (?,?,?,?,?,?,?,?,?)`,
    exameId, id, b.tipo, b.dataExame, validade, b.resultado === "INAPTO" ? "INAPTO" : "APTO",
    b.clinica || null, b.medico || null, b.observacoes || null,
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "Exame", entidadeId: exameId, acao: "CRIAR", resumo: `ASO ${LABEL_EXAME[b.tipo]} de ${b.dataExame}${validade ? ` (válido até ${validade})` : ""}` });
  return NextResponse.json({ id: exameId }, { status: 201 });
}
