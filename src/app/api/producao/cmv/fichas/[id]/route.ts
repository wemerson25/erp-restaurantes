import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ativarFicha, atualizarPrecoVenda, salvarFicha, validarFicha } from "@/lib/cmv-db";

// PUT edita a ficha inteira · PATCH { ativo } ou { precoVenda } (aplicar o preço sugerido)
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const f = await validarFicha(await req.json(), id);
  if (typeof f === "string") return NextResponse.json({ error: f }, { status: 400 });
  try {
    await salvarFicha(id, f);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao salvar" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const b = await req.json();
  if (b.precoVenda !== undefined) {
    const preco = Number(String(b.precoVenda).replace(",", "."));
    if (!Number.isFinite(preco) || preco <= 0) return NextResponse.json({ error: "Preço inválido" }, { status: 400 });
    await atualizarPrecoVenda(id, Math.round(preco * 100) / 100);
  }
  if (b.ativo !== undefined) await ativarFicha(id, b.ativo !== false);
  return NextResponse.json({ ok: true });
}
