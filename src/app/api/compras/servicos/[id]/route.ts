import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
  const { id } = await params;
  const body = await req.json();
  const { status, observacoes, responsavelId, responsavelNome } = body;

  const updates: string[] = [];
  const values: unknown[] = [];

  if (status !== undefined) { updates.push('"status"=?'); values.push(status); }
  if (observacoes !== undefined) { updates.push('"observacoes"=?'); values.push(observacoes); }
  if (responsavelId !== undefined) { updates.push('"responsavelId"=?'); values.push(responsavelId); }
  if (responsavelNome !== undefined) { updates.push('"responsavelNome"=?'); values.push(responsavelNome); }
  updates.push('"updatedAt"=CURRENT_TIMESTAMP');

  if (updates.length === 1) return NextResponse.json({ error: "Nada a atualizar" }, { status: 400 });

  values.push(id);
  await prisma.$executeRawUnsafe(
    `UPDATE "RequisicaoServico" SET ${updates.join(",")} WHERE id=?`, ...values,
  );

  if (responsavelId && responsavelNome) {
    const [respRows, svcRows] = await Promise.all([
      prisma.$queryRawUnsafe<{ telefone: string }[]>(
        `SELECT telefone FROM "Responsavel" WHERE id=? AND ativo=1`, responsavelId,
      ),
      prisma.$queryRawUnsafe<{ titulo: string; urgencia: string }[]>(
        `SELECT titulo, urgencia FROM "RequisicaoServico" WHERE id=?`, id,
      ),
    ]);
    const telefone = respRows[0]?.telefone;
    const svc = svcRows[0];
    if (telefone && svc) {
      await sendWhatsAppText(
        telefone,
        `Olá ${responsavelNome}! 👋\n\nVocê foi atribuído como responsável pelo serviço:\n*${svc.titulo}*\n\nUrgência: ${svc.urgencia}\n\nAcesse o sistema para acompanhar.`,
      );
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(`DELETE FROM "RequisicaoServico" WHERE id=?`, id);
  return NextResponse.json({ ok: true });
}
