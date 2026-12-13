import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

export type ProdutoInstancia = {
  id: string;
  restaurante: string;
  setor: string;
  metaSemanal: number;
  qtdPorPacote: number;
  ativo: boolean;
};

export type ProdutoCatalogo = {
  nome: string;
  categoria: string;
  unidade: string;
  descricao: string;
  pedidoAgregado: boolean;
  ordemCategoria: number;
  instancias: ProdutoInstancia[];
};

export async function GET() {
  await ensureComprasTables();

  const rows = await prisma.$queryRawUnsafe<{
    id: string;
    nome: string;
    categoria: string;
    unidade: string;
    descricao: string | null;
    pedidoAgregado: number;
    ordemCategoria: number;
    restaurante: string | null;
    setor: string | null;
    metaSemanal: number;
    qtdPorPacote: number;
    ativo: number;
  }[]>(
    `SELECT id, nome, categoria, unidade, descricao, pedidoAgregado, ordemCategoria, restaurante, setor, metaSemanal, qtdPorPacote, ativo
     FROM "ProdutoEstoque"
     ORDER BY ordemCategoria, categoria, nome, restaurante, setor`,
  );

  const map = new Map<string, ProdutoCatalogo>();
  for (const r of rows) {
    const key = r.nome.toLowerCase().trim();
    if (!map.has(key)) {
      map.set(key, {
        nome: r.nome,
        categoria: r.categoria,
        unidade: r.unidade,
        descricao: r.descricao ?? "",
        pedidoAgregado: !!r.pedidoAgregado,
        ordemCategoria: Number(r.ordemCategoria ?? 0),
        instancias: [],
      });
    }
    // Preferir categoria/descrição de uma instância ativa, se houver, para exibição no topo do card
    if (r.ativo) {
      const g = map.get(key)!;
      g.categoria = r.categoria;
      g.descricao = r.descricao ?? "";
      g.pedidoAgregado = !!r.pedidoAgregado;
    }
    map.get(key)!.instancias.push({
      id: r.id,
      restaurante: r.restaurante ?? "",
      setor: r.setor ?? "Geral",
      metaSemanal: Number(r.metaSemanal ?? 0),
      qtdPorPacote: Number(r.qtdPorPacote ?? 1),
      ativo: !!r.ativo,
    });
  }

  const catalogo = Array.from(map.values()).sort((a, b) => {
    if (a.ordemCategoria !== b.ordemCategoria) return a.ordemCategoria - b.ordemCategoria;
    return a.nome.localeCompare(b.nome);
  });

  return NextResponse.json(catalogo);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const body = await req.json();
  const { nome, categoria, unidade, restaurante, setor, metaSemanal, qtdPorPacote } = body;

  if (!nome) return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });
  if (!restaurante) return NextResponse.json({ error: "Restaurante é obrigatório" }, { status: 400 });

  // Check for existing row (ativa ou inativa) nesse restaurante/setor
  const existing = await prisma.$queryRawUnsafe<{ id: string; ativo: number }[]>(
    `SELECT id, ativo FROM "ProdutoEstoque"
     WHERE LOWER(TRIM(nome))=LOWER(TRIM(?)) AND restaurante=? AND setor=?`,
    nome, restaurante, setor ?? "Geral",
  );
  if (existing.length > 0 && existing[0].ativo) {
    return NextResponse.json({ error: "Este produto já existe nesse restaurante/setor" }, { status: 409 });
  }
  if (existing.length > 0 && !existing[0].ativo) {
    // Já existia mas estava desativado — reativa em vez de duplicar
    await prisma.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque" SET ativo=1, metaSemanal=?, qtdPorPacote=? WHERE id=?`,
      Number(metaSemanal ?? 0), Number(qtdPorPacote ?? 1), existing[0].id,
    );
    return NextResponse.json({ id: existing[0].id }, { status: 201 });
  }

  const cat = (categoria ?? "GERAL").toUpperCase();
  const ordemRow = await prisma.$queryRawUnsafe<{ ordem: number }[]>(
    `SELECT ordem FROM "Fornecedor" WHERE UPPER(nome)=?`, cat,
  );
  const ordemCategoria = ordemRow[0]?.ordem ?? 99;

  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ProdutoEstoque"
       ("id","nome","categoria","unidade","quantidadeAtual","quantidadeMinima",
        "metaSemanal","qtdPorPacote","ilimitado","restaurante","setor","ordemCategoria","ativo")
     VALUES (?,?,?,?,0,0,?,?,0,?,?,?,1)`,
    id,
    nome.trim(),
    cat,
    unidade ?? "un",
    Number(metaSemanal ?? 0),
    Number(qtdPorPacote ?? 1),
    restaurante,
    setor ?? "Geral",
    ordemCategoria,
  );

  return NextResponse.json({ id }, { status: 201 });
}
