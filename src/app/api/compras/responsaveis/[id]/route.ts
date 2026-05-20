import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { nome, telefone, cargo } = await req.json();

  const updates: string[] = [];
  const values: unknown[] = [];
  if (nome !== undefined) { updates.push('"nome"=?'); values.push(nome); }
  if (telefone !== undefined) { updates.push('"telefone"=?'); values.push(telefone); }
  if (cargo !== undefined) { updates.push('"cargo"=?'); values.push(cargo); }

  if (updates.length === 0) return NextResponse.json({ error: "Nada a atualizar" }, { status: 400 });
  values.push(id);
  await prisma.$executeRawUnsafe(`UPDATE "Responsavel" SET ${updates.join(",")} WHERE id=?`, ...values);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(`UPDATE "Responsavel" SET ativo=0 WHERE id=?`, id);
  return NextResponse.json({ ok: true });
}
