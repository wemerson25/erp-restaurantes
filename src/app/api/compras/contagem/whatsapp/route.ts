import { NextRequest, NextResponse } from "next/server";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildContagemMsg } from "@/lib/whatsapp-templates";

type ItemContagem = {
  nome: string;
  categoria: string;
  unidade: string;
  qtdContada: number;
  naoPrecisa: boolean;
};

export async function POST(req: NextRequest) {
  const body = await req.json() as {
    telefone?: string;
    restaurante?: string;
    setor?: string;
    semanaRef?: string;
    responsavel?: string;
    itens?: ItemContagem[];
  };

  const { telefone = "", restaurante = "", setor = "", semanaRef = "", responsavel = "", itens = [] } = body;

  if (!telefone) {
    return NextResponse.json({ ok: false, error: "Telefone é obrigatório" }, { status: 400 });
  }
  if (!itens.length) {
    return NextResponse.json({ ok: false, error: "Nenhum item contado" }, { status: 400 });
  }

  const msg = buildContagemMsg(restaurante, setor, semanaRef, responsavel, itens);
  const result = await sendWhatsAppText(telefone, msg);
  return NextResponse.json(result);
}
