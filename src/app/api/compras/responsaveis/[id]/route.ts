import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function gerarLogin(nome: string): string {
  return nome.split(/\s+/)[0]
    .normalize("NFD").replace(/\p{Mn}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { nome, telefone, cargo, senha, permissao, categorias } = await req.json();

  const updates: string[] = [];
  const values: unknown[] = [];
  if (nome !== undefined) {
    updates.push('"nome"=?'); values.push(nome);
    updates.push('"login"=?'); values.push(gerarLogin(nome));
  }
  if (telefone !== undefined) { updates.push('"telefone"=?'); values.push(telefone); }
  if (cargo !== undefined) { updates.push('"cargo"=?'); values.push(cargo); }
  if (senha !== undefined) { updates.push('"senha"=?'); values.push(senha); }
  if (permissao !== undefined) { updates.push('"permissao"=?'); values.push(permissao); }
  if (categorias !== undefined) { updates.push('"categorias"=?'); values.push(categorias); }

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
