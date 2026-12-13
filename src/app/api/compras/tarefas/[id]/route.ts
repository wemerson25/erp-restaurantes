import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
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

  if (responsavelId && responsavelNome) {
    const [respRows, tarefaRows] = await Promise.all([
      prisma.$queryRawUnsafe<{ telefone: string; login: string | null; senha: string | null }[]>(
        `SELECT telefone, login, senha FROM "Responsavel" WHERE id=? AND ativo=1`, responsavelId,
      ),
      prisma.$queryRawUnsafe<{ titulo: string; prioridade: string; prazo: string | null; createdAt: string; updatedAt: string }[]>(
        `SELECT titulo, prioridade, prazo, createdAt, updatedAt FROM "Tarefa" WHERE id=?`, id,
      ),
    ]);
    const resp = respRows[0];
    const t = tarefaRows[0];
    if (resp?.telefone && t) {
      const r = await sendWhatsAppText(
        resp.telefone,
        buildWhatsappMsg({
          nome: responsavelNome, titulo: t.titulo,
          urgencia: t.prioridade, tipo: "tarefa",
          createdAt: t.createdAt, updatedAt: t.updatedAt,
          prazo: t.prazo,
          login: resp.login,
          senha: resp.senha,
        }),
      );
      if (r.ok) {
        await prisma.$executeRawUnsafe(
          `UPDATE "Tarefa" SET ultimaNotificacao=CURRENT_TIMESTAMP WHERE id=?`, id,
        );
      }
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(
    `UPDATE "Tarefa" SET status='CANCELADA',"updatedAt"=CURRENT_TIMESTAMP WHERE id=?`, id,
  );
  return NextResponse.json({ ok: true });
}
