import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
  const { id } = await params;
  const body = await req.json();

  const atual = await prisma.$queryRawUnsafe<{ nome: string }[]>(
    `SELECT nome FROM "Fornecedor" WHERE id=?`, id,
  );
  if (atual.length === 0) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  if ("nome" in body) {
    const novoNome = String(body.nome ?? "").trim().toUpperCase();
    if (!novoNome) return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });

    const duplicado = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "Fornecedor" WHERE UPPER(nome)=? AND id<>?`, novoNome, id,
    );
    if (duplicado.length > 0) {
      return NextResponse.json({ error: "Já existe um fornecedor/categoria com esse nome" }, { status: 409 });
    }

    // Renomear propaga para todos os produtos que usam esse fornecedor/categoria
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET categoria=? WHERE categoria=?`,
      novoNome, atual[0].nome,
    );
    await prisma.$executeRawUnsafe(`UPDATE "Fornecedor" SET nome=? WHERE id=?`, novoNome, id);
  }

  if ("ativo" in body) {
    await prisma.$executeRawUnsafe(`UPDATE "Fornecedor" SET ativo=? WHERE id=?`, body.ativo ? 1 : 0, id);
  }

  if ("aviso" in body) {
    await prisma.$executeRawUnsafe(`UPDATE "Fornecedor" SET aviso=? WHERE id=?`, String(body.aviso ?? "").trim() || null, id);
  }

  return NextResponse.json({ ok: true });
}
