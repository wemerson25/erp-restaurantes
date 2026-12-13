import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

const TIPOS = ["ENTRADA", "SAIDA"];

type AnexoInput = { nome: string; mimeType: string; dados: string };

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const { tipo, descricao = null, valor, horario = null, anexo } = body as {
    tipo?: string; descricao?: string | null; valor?: number; horario?: string | null; anexo?: AnexoInput;
  };

  if (!TIPOS.includes(tipo ?? "")) return NextResponse.json({ error: "tipo inválido" }, { status: 400 });
  if (valor == null || isNaN(Number(valor))) return NextResponse.json({ error: "valor obrigatório" }, { status: 400 });
  if (!anexo || !anexo.dados) return NextResponse.json({ error: "Anexe a nota/comprovante do lançamento" }, { status: 400 });

  const conf = await prisma.$queryRawUnsafe<{ status: string }[]>(`SELECT status FROM "ConferenciaCaixa" WHERE id=?`, id);
  if (conf.length === 0) return NextResponse.json({ error: "Conferência não encontrada" }, { status: 404 });
  if (conf[0].status === "FECHADO") return NextResponse.json({ error: "Conferência já fechada" }, { status: 400 });

  // Não há mais carteira PIX/Pré-pago pra movimentar — entradas/saídas manuais são sempre
  // do caixa físico (dinheiro).
  const movId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "MovimentoCaixa" ("id","conferenciaCaixaId","tipo","carteira","descricao","valor","horario","anexo")
     VALUES (?,?,?,'DINHEIRO',?,?,?,?)`,
    movId, id, tipo, descricao, Number(valor), horario, JSON.stringify(anexo),
  );

  return NextResponse.json({ id: movId, ok: true });
}
