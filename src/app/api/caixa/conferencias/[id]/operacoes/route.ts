import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

type AnexoInput = { nome: string; mimeType: string; dados: string };

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const {
    observacao = null, numeroControle = null,
    dinheiro = 0, debito = 0, credito = 0, creditoOnline = 0, ifoodOnline = 0, pedeaiOnline = 0,
    refeicao = 0, alimentacao = 0, valePresente = 0, depositoPix = 0,
    pixViaChave = false, anexoPix = null,
  } = body as {
    observacao?: string | null; numeroControle?: string | null;
    dinheiro?: number; debito?: number; credito?: number; creditoOnline?: number; ifoodOnline?: number; pedeaiOnline?: number;
    refeicao?: number; alimentacao?: number; valePresente?: number; depositoPix?: number;
    pixViaChave?: boolean; anexoPix?: AnexoInput | null;
  };

  const conf = await prisma.$queryRawUnsafe<{ status: string }[]>(`SELECT status FROM "ConferenciaCaixa" WHERE id=?`, id);
  if (conf.length === 0) return NextResponse.json({ error: "Conferência não encontrada" }, { status: 404 });
  if (conf[0].status === "FECHADO") return NextResponse.json({ error: "Conferência já fechada" }, { status: 400 });

  const valorPix = Number(depositoPix) || 0;
  // PIX via chave (não pela maquininha) não tem relatório de máquina pra conferir —
  // o comprovante anexado é a única prova, por isso é obrigatório nesse caso.
  if (valorPix > 0 && pixViaChave && (!anexoPix || !anexoPix.dados)) {
    return NextResponse.json({ error: "Anexe o comprovante do PIX via chave" }, { status: 400 });
  }

  const countRes = await prisma.$queryRawUnsafe<{ c: number }[]>(`SELECT COUNT(*) as c FROM "OperacaoCaixa" WHERE conferenciaCaixaId=?`, id);
  const numero = (countRes[0]?.c ?? 0) + 1;

  const opId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "OperacaoCaixa"
       ("id","conferenciaCaixaId","numero","observacao","numeroControle","dinheiro","debito","credito","creditoOnline","ifoodOnline","pedeaiOnline","refeicao","alimentacao","valePresente","depositoPix","pixViaChave","anexoPix")
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    opId, id, numero, observacao, numeroControle,
    Number(dinheiro) || 0, Number(debito) || 0, Number(credito) || 0, Number(creditoOnline) || 0,
    Number(ifoodOnline) || 0, Number(pedeaiOnline) || 0,
    Number(refeicao) || 0, Number(alimentacao) || 0, Number(valePresente) || 0, valorPix,
    valorPix > 0 && pixViaChave ? 1 : 0,
    valorPix > 0 && pixViaChave && anexoPix ? JSON.stringify(anexoPix) : null,
  );

  return NextResponse.json({ id: opId, numero, ok: true });
}
