import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
  const { id } = await params;
  const body = await req.json();

  const rows = await prisma.$queryRawUnsafe<{ nome: string }[]>(
    `SELECT nome FROM "ProdutoEstoque" WHERE id=?`, id,
  );
  if (rows.length === 0) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  const nomeAtual = rows[0].nome;

  // If categoria is being updated, apply to ALL rows with the same nome
  if ("categoria" in body) {
    const cat = String(body.categoria).toUpperCase();
    const ordemRow = await prisma.$queryRawUnsafe<{ ordem: number }[]>(
      `SELECT ordem FROM "Fornecedor" WHERE UPPER(nome)=?`, cat,
    );
    const ordemCategoria = ordemRow[0]?.ordem ?? 99;

    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET categoria=?, ordemCategoria=? WHERE LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      cat, ordemCategoria, nomeAtual,
    );
  }

  // If unidade is being updated, apply to ALL rows with the same nome
  if ("unidade" in body) {
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET unidade=? WHERE LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      body.unidade, nomeAtual,
    );
  }

  // If descricao is being updated, apply to ALL rows with the same nome (atributo do produto, não da instância)
  if ("descricao" in body) {
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET descricao=? WHERE LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      String(body.descricao ?? ""), nomeAtual,
    );
  }

  // Se pedidoAgregado for alterado, aplica a TODAS as linhas com o mesmo nome (atributo do produto,
  // já que o pedido agregado soma a contagem de todas as lojas — não faz sentido só numa loja)
  if ("pedidoAgregado" in body) {
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET pedidoAgregado=? WHERE LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      body.pedidoAgregado ? 1 : 0, nomeAtual,
    );
  }

  // If nome is being updated (rename do produto), apply to ALL rows with the same nome antigo
  if ("nome" in body) {
    const novoNome = String(body.nome ?? "").trim();
    if (!novoNome) return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET nome=? WHERE LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      novoNome, nomeAtual,
    );
  }

  // metaSemanal, quantidadeMinima, qtdPorPacote e ativo são por instância (loja/setor)
  const updates: string[] = [];
  const values: unknown[] = [];
  if ("metaSemanal" in body) { updates.push("metaSemanal=?"); values.push(Number(body.metaSemanal)); }
  if ("quantidadeMinima" in body) { updates.push("quantidadeMinima=?"); values.push(Number(body.quantidadeMinima)); }
  if ("qtdPorPacote" in body) { updates.push("qtdPorPacote=?"); values.push(Number(body.qtdPorPacote)); }
  if ("ativo" in body) { updates.push("ativo=?"); values.push(body.ativo ? 1 : 0); }

  if (updates.length > 0) {
    values.push(id);
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET ${updates.join(",")} WHERE id=?`,
      ...values,
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await ensureComprasTables();
  const { id } = await params;

  // Soft-delete: deactivate the row
  await prisma.$executeRawUnsafe(`UPDATE "ProdutoEstoque" SET ativo=0 WHERE id=?`, id);

  return NextResponse.json({ ok: true });
}
