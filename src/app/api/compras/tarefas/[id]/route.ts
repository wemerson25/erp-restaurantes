import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppText } from "@/lib/whatsapp";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const { status, responsavelId, responsavelNome, titulo, descricao, prioridade, prazo, categoria } = body;

  const updates: string[] = [];
  const values: unknown[] = [];

  if (status !== undefined) { updates.push('"status"=?'); values.push(status); }
  if (responsavelId !== undefined) { updates.push('"responsavelId"=?'); values.push(responsavelId); }
  if (responsavelNome !== undefined) { updates.push('"responsavelNome"=?'); values.push(responsavelNome); }
  if (titulo !== undefined) { updates.push('"titulo"=?'); values.push(titulo); }
  if (descricao !== undefined) { updates.push('"descricao"=?'); values.push(descricao); }
  if (prioridade !== undefined) { updates.push('"prioridade"=?'); values.push(prioridade); }
  if (prazo !== undefined) { updates.push('"prazo"=?'); values.push(prazo); }
  if (categoria !== undefined) { updates.push('"categoria"=?'); values.push(categoria); }

  if (updates.length === 0) return NextResponse.json({ error: "Nada a atualizar" }, { status: 400 });

  updates.push('"updatedAt"=CURRENT_TIMESTAMP');
  values.push(id);
  await prisma.$executeRawUnsafe(`UPDATE "Tarefa" SET ${updates.join(",")} WHERE id=?`, ...values);

  if (responsavelId) {
    const rows = await prisma.$queryRawUnsafe<{ telefone: string; nome: string; titulo: string }[]>(
      `SELECT r.telefone, r.nome, t.titulo FROM "Responsavel" r, "Tarefa" t WHERE r.id=? AND t.id=?`,
      responsavelId, id,
    );
    if (rows[0]?.telefone) {
      await sendWhatsAppText(
        rows[0].telefone,
        `Olá ${rows[0].nome}! 👋\n\nVocê foi atribuído como responsável pela tarefa:\n*${rows[0].titulo}*\n\nAcesse o sistema para acompanhar.`,
      );
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(
    `UPDATE "Tarefa" SET status='CANCELADA',"updatedAt"=CURRENT_TIMESTAMP WHERE id=?`, id
  );
  return NextResponse.json({ ok: true });
}
