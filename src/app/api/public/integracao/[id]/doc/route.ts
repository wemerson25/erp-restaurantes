import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

const TIPOS_VALIDOS = ["RG_FRENTE", "RG_VERSO", "COMPROVANTE", "CERTIDAO"];
// uma certidão por dependente: CERTIDAO, CERTIDAO_2 … CERTIDAO_10
const isTipoValido = (t: string) => TIPOS_VALIDOS.includes(t) || /^CERTIDAO_([2-9]|10)$/.test(t);

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tipo, nome, dados, mimeType } = await req.json();

  if (!isTipoValido(tipo)) {
    return NextResponse.json({ error: "Tipo de documento inválido." }, { status: 400 });
  }
  if (!dados || !nome || !mimeType) {
    return NextResponse.json({ error: "Dados do documento incompletos." }, { status: 400 });
  }

  // Verify the integration record exists
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "Integracao" WHERE id=? LIMIT 1`, id,
  );
  if (!rows[0]) return NextResponse.json({ error: "Integração não encontrada." }, { status: 404 });

  // Replace if already exists for this tipo
  await prisma.$executeRawUnsafe(
    `DELETE FROM "IntegracaoDoc" WHERE integracaoId=? AND tipo=?`, id, tipo,
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO "IntegracaoDoc" (id, integracaoId, tipo, nome, dados, mimeType) VALUES (?, ?, ?, ?, ?, ?)`,
    randomUUID(), id, tipo, nome, dados, mimeType,
  );

  return NextResponse.json({ ok: true });
}
