import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";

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
    `UPDATE "RequisicaoCompra" SET ${updates.join(",")} WHERE id=?`, ...values,
  );

  if (responsavelId && responsavelNome) {
    const [respRows, reqRows] = await Promise.all([
      prisma.$queryRawUnsafe<{ telefone: string }[]>(
        `SELECT telefone FROM "Responsavel" WHERE id=? AND ativo=1`, responsavelId,
      ),
      prisma.$queryRawUnsafe<{ titulo: string; urgencia: string; createdAt: string; updatedAt: string }[]>(
        `SELECT titulo, urgencia, createdAt, updatedAt FROM "RequisicaoCompra" WHERE id=?`, id,
      ),
    ]);
    const telefone = respRows[0]?.telefone;
    const req_ = reqRows[0];
    if (telefone && req_) {
      const r = await sendWhatsAppText(
        telefone,
        buildWhatsappMsg({
          nome: responsavelNome, titulo: req_.titulo,
          urgencia: req_.urgencia, tipo: "compra",
          createdAt: req_.createdAt, updatedAt: req_.updatedAt,
        }),
      );
      if (r.ok) {
        await prisma.$executeRawUnsafe(
          `UPDATE "RequisicaoCompra" SET ultimaNotificacao=CURRENT_TIMESTAMP WHERE id=?`, id,
        );
      }
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(`DELETE FROM "ItemRequisicao" WHERE requisicaoId=?`, id);
  await prisma.$executeRawUnsafe(`DELETE FROM "RequisicaoCompra" WHERE id=?`, id);
  return NextResponse.json({ ok: true });
}
