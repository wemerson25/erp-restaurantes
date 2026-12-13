import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";

export async function POST() {
  await ensureComprasTables();

  const inserted = 0;

  // JavaScript-level deduplication: same nome+restaurante+setor → keep highest metaSemanal
  const rows = await prisma.$queryRawUnsafe<{
    id: string;
    nome: string;
    restaurante: string | null;
    setor: string | null;
    metaSemanal: number;
  }[]>(
    `SELECT id, nome, restaurante, setor, metaSemanal
     FROM "ProdutoEstoque"
     WHERE ativo=1
     ORDER BY metaSemanal DESC`,
  );

  const seen = new Map<string, string>(); // key → winning id
  const toDelete: string[] = [];

  for (const r of rows) {
    const key = [
      r.nome.toLowerCase().trim(),
      (r.restaurante ?? "").toLowerCase(),
      (r.setor ?? "geral").toLowerCase(),
    ].join("|");

    if (seen.has(key)) {
      toDelete.push(r.id);
    } else {
      seen.set(key, r.id);
    }
  }

  let deduped = 0;
  if (toDelete.length > 0) {
    const placeholders = toDelete.map(() => "?").join(",");
    // Remove contagem/historico references first
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ContagemSemanal" WHERE produtoId IN (${placeholders})`,
      ...toDelete,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "HistoricoEstoque" WHERE produtoId IN (${placeholders})`,
      ...toDelete,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ProdutoEstoque" WHERE id IN (${placeholders})`,
      ...toDelete,
    );
    deduped = toDelete.length;
  }

  return NextResponse.json({ ok: true, inserted, deduped });
}
