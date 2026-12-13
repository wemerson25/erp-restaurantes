import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { getSemanaRef, calcularPedido } from "@/lib/calculos-estoque";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";
import { randomUUID } from "crypto";

type ContagemRow = { produtoId: string; qtdContada: number; qtdDeposito: number; naoPrecisa: number };
type PedidoRow = {
  id: string; restaurante: string; setor: string;
  responsavelId: string | null; responsavelNome: string | null; status: string;
};

type PedidoItem = {
  produto: Record<string, unknown>;
  contagem: number;
  deposito: number;
  qtdPedido: number;
  unidadeExibida: string;
};

export async function GET(req: NextRequest) {
  await ensureComprasTables();
  const semana = req.nextUrl.searchParams.get("semana") ?? getSemanaRef();
  const restauranteFiltro = req.nextUrl.searchParams.get("restaurante") ?? "";

  const [produtos, contagens] = await Promise.all([
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM "ProdutoEstoque" WHERE ativo=1 AND metaSemanal > 0 ORDER BY ordemCategoria, categoria, nome`,
    ),
    prisma.$queryRawUnsafe<ContagemRow[]>(
      `SELECT produtoId, qtdContada, qtdDeposito, naoPrecisa FROM "ContagemSemanal" WHERE semanaRef=?`,
      semana,
    ),
  ]);

  const contagemMap = Object.fromEntries(contagens.map((c) => [c.produtoId, c]));

  // Aggregate counts across setores for the same product+loja
  const prodAgg: Record<string, { firstId: string; p: Record<string, unknown>; total: number; deposito: number; contribuicoes: number; naoPrecisaCount: number }> = {};
  for (const p of produtos) {
    const restaurante = String(p.restaurante ?? "");
    if (restauranteFiltro && restaurante !== restauranteFiltro) continue;
    if (p.ilimitado) continue;
    const key = `${restaurante}|${String(p.nome).toLowerCase().trim()}`;
    const c = contagemMap[String(p.id)];
    if (!prodAgg[key]) prodAgg[key] = { firstId: String(p.id), p, total: 0, deposito: 0, contribuicoes: 0, naoPrecisaCount: 0 };
    prodAgg[key].total += c?.qtdContada ?? 0;
    prodAgg[key].deposito += c?.qtdDeposito ?? 0;
    if (c) {
      prodAgg[key].contribuicoes += 1;
      if (c.naoPrecisa) prodAgg[key].naoPrecisaCount += 1;
    }
  }

  // Group by restaurante > categoria (all items, no qty filter — client decides display)
  const grupos: Record<string, Record<string, unknown[]>> = {};
  for (const { firstId, p, total, deposito, contribuicoes, naoPrecisaCount } of Object.values(prodAgg)) {
    const restaurante = String(p.restaurante ?? "");
    const categoria = String(p.categoria ?? "GERAL");
    if (!grupos[restaurante]) grupos[restaurante] = {};
    if (!grupos[restaurante][categoria]) grupos[restaurante][categoria] = [];
    grupos[restaurante][categoria].push({
      id: firstId,
      nome: String(p.nome),
      unidade: String(p.unidade),
      metaSemanal: Number(p.metaSemanal),
      qtdPorPacote: Number(p.qtdPorPacote ?? 1),
      ilimitado: Number(p.ilimitado),
      sacaThresholdCheia: p.sacaThresholdCheia != null ? Number(p.sacaThresholdCheia) : null,
      sacaThresholdMeia: p.sacaThresholdMeia != null ? Number(p.sacaThresholdMeia) : null,
      ordemCategoria: Number(p.ordemCategoria ?? 99),
      contagemAtual: total,
      depositoAtual: deposito,
      // "Não precisa" só exclui o item do pedido quando TODAS as contagens que compõem
      // essa linha (pode juntar mais de um setor com o mesmo nome) foram marcadas assim —
      // se algum setor ainda precisa, a linha combinada continua aparecendo.
      naoPrecisa: contribuicoes > 0 && naoPrecisaCount === contribuicoes,
    });
  }

  const result = Object.entries(grupos)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([restaurante, cats]) => ({
      restaurante,
      categorias: Object.entries(cats)
        .map(([categoria, itens]) => ({
          categoria,
          ordemCategoria: (itens[0] as Record<string, unknown>)?.ordemCategoria as number ?? 99,
          itens,
        }))
        .sort((a, b) => a.ordemCategoria - b.ordemCategoria),
    }));

  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const {
    semanaRef, restaurante = "", setor = "Geral",
    responsavelId, responsavelNome,
  } = await req.json();

  if (!semanaRef || !responsavelId || !responsavelNome) {
    return NextResponse.json({ error: "semanaRef, responsavelId e responsavelNome são obrigatórios" }, { status: 400 });
  }

  const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "PedidoContagem" WHERE semanaRef=? AND restaurante=? AND setor=?`,
    semanaRef, restaurante, setor,
  );

  let pedidoId: string;
  if (existing.length > 0) {
    pedidoId = existing[0].id;
    await prisma.$executeRawUnsafe(
      `UPDATE "PedidoContagem" SET responsavelId=?, responsavelNome=?, updatedAt=CURRENT_TIMESTAMP WHERE id=?`,
      responsavelId, responsavelNome, pedidoId,
    );
  } else {
    pedidoId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "PedidoContagem" (id,semanaRef,restaurante,setor,responsavelId,responsavelNome) VALUES (?,?,?,?,?,?)`,
      pedidoId, semanaRef, restaurante, setor, responsavelId, responsavelNome,
    );
  }

  const respRows = await prisma.$queryRawUnsafe<{ telefone: string }[]>(
    `SELECT telefone FROM "Responsavel" WHERE id=? AND ativo=1`, responsavelId,
  );
  const telefone = respRows[0]?.telefone;
  if (telefone) {
    const titulo = `Pedido ${setor}${restaurante ? ` — ${restaurante}` : ""}`;
    const now = new Date().toISOString();
    await sendWhatsAppText(
      telefone,
      buildWhatsappMsg({ nome: responsavelNome, titulo, urgencia: "MEDIA", tipo: "compra", createdAt: now, updatedAt: now }),
    );
  }

  return NextResponse.json({ ok: true, id: pedidoId });
}
