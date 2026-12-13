import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
  const { id } = await params;
  const body = await req.json();
  const { status, observacoes, responsavelId, responsavelNome, prazo } = body;

  const updates: string[] = [];
  const values: unknown[] = [];

  if (status !== undefined) { updates.push('"status"=?'); values.push(status); }
  if (observacoes !== undefined) { updates.push('"observacoes"=?'); values.push(observacoes); }
  if (responsavelId !== undefined) { updates.push('"responsavelId"=?'); values.push(responsavelId); }
  if (responsavelNome !== undefined) { updates.push('"responsavelNome"=?'); values.push(responsavelNome); }
  if (prazo !== undefined) { updates.push('"prazo"=?'); values.push(prazo); }
  updates.push('"updatedAt"=CURRENT_TIMESTAMP');

  if (updates.length === 1) return NextResponse.json({ error: "Nada a atualizar" }, { status: 400 });

  values.push(id);
  await prisma.$executeRawUnsafe(
    `UPDATE "RequisicaoCompra" SET ${updates.join(",")} WHERE id=?`, ...values,
  );

  if (responsavelId && responsavelNome) {
    const [respRows, reqRows] = await Promise.all([
      prisma.$queryRawUnsafe<{ telefone: string; login: string | null; senha: string | null }[]>(
        `SELECT telefone, login, senha FROM "Responsavel" WHERE id=? AND ativo=1`, responsavelId,
      ),
      prisma.$queryRawUnsafe<{ titulo: string; urgencia: string; prazo: string | null; createdAt: string; updatedAt: string }[]>(
        `SELECT titulo, urgencia, prazo, createdAt, updatedAt FROM "RequisicaoCompra" WHERE id=?`, id,
      ),
    ]);
    const resp = respRows[0];
    const req_ = reqRows[0];
    if (resp?.telefone && req_) {
      const r = await sendWhatsAppText(
        resp.telefone,
        buildWhatsappMsg({
          nome: responsavelNome, titulo: req_.titulo,
          urgencia: req_.urgencia, tipo: "compra",
          createdAt: req_.createdAt, updatedAt: req_.updatedAt,
          prazo: req_.prazo,
          login: resp.login,
          senha: resp.senha,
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
