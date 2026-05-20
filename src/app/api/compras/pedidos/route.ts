import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { getSemanaRef, calcularPedido } from "@/lib/calculos-estoque";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";
import { randomUUID } from "crypto";

type ContagemRow = { produtoId: string; qtdContada: number; qtdDeposito: number };
type PedidoRow = {
  id: string; restaurante: string; setor: string;
  responsavelId: string | null; responsavelNome: string | null; status: string;
};

export async function GET(req: NextRequest) {
  await ensureComprasTables();
  const semana = req.nextUrl.searchParams.get("semana") ?? getSemanaRef();
  const restauranteFiltro = req.nextUrl.searchParams.get("restaurante") ?? "";

  const [produtos, contagens, pedidos] = await Promise.all([
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM "ProdutoEstoque" WHERE ativo=1 ORDER BY ordemCategoria, categoria, nome`,
    ),
    prisma.$queryRawUnsafe<ContagemRow[]>(
      `SELECT produtoId, qtdContada, qtdDeposito FROM "ContagemSemanal" WHERE semanaRef=?`,
      semana,
    ),
    prisma.$queryRawUnsafe<PedidoRow[]>(
      `SELECT * FROM "PedidoContagem" WHERE semanaRef=?`,
      semana,
    ),
  ]);

  const contagemMap = Object.fromEntries(contagens.map((c) => [c.produtoId, c]));
  const pedidoMap = Object.fromEntries(pedidos.map((p) => [`${p.restaurante}|${p.setor}`, p]));

  const grupos: Record<string, Record<string, unknown[]>> = {};

  for (const p of produtos) {
    const restaurante = String(p.restaurante ?? "");
    const setor = String(p.setor ?? "Geral");

    if (restauranteFiltro && restaurante !== restauranteFiltro) continue;

    const c = contagemMap[p.id as string];
    const contagem = c?.qtdContada ?? 0;
    const deposito = c?.qtdDeposito ?? 0;
    const { qtd, unidadeExibida } = calcularPedido(p as never, contagem, deposito, String(p.unidade));

    if (qtd <= 0 || p.ilimitado) continue;

    if (!grupos[restaurante]) grupos[restaurante] = {};
    if (!grupos[restaurante][setor]) grupos[restaurante][setor] = [];

    grupos[restaurante][setor].push({ produto: p, contagem, deposito, qtdPedido: qtd, unidadeExibida });
  }

  const result = Object.entries(grupos)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([restaurante, setores]) => ({
      restaurante,
      setores: Object.entries(setores)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([setor, itens]) => ({
          setor,
          itens,
          pedido: pedidoMap[`${restaurante}|${setor}`] ?? null,
        })),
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
