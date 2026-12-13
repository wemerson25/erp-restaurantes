import { NextRequest, NextResponse } from "next/server";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildPedidoMsg } from "@/lib/whatsapp-templates";

type ItemPedido = { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string };

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const body = await req.json() as {
    telefone?: string;
    restaurante?: string;
    semanaRef?: string;
    itens?: ItemPedido[];
  };

  const { telefone = "", restaurante = "", semanaRef = "", itens = [] } = body;

  if (!telefone) {
    return NextResponse.json({ ok: false, error: "Telefone é obrigatório" }, { status: 400 });
  }
  if (!itens.length) {
    return NextResponse.json({ ok: false, error: "Nenhum item a pedir" }, { status: 400 });
  }

  const msg = buildPedidoMsg(restaurante, semanaRef, itens);
  const result = await sendWhatsAppText(telefone, msg);
  return NextResponse.json(result);
}
