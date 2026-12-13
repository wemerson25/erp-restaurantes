import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { fichasQueUsam, historicoPrecos, lancarPreco, validarLancamento } from "@/lib/cmv-db";

// Lançamentos de preço do insumo.
// GET histórico · POST { data, quantidade, valorTotal, fornecedor?, observacao? }
// O POST devolve as fichas que usam o insumo, já recalculadas, para mostrar o impacto.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  return NextResponse.json(await historicoPrecos(id));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const l = validarLancamento(await req.json());
  if (typeof l === "string") return NextResponse.json({ error: l }, { status: 400 });
  const erro = await lancarPreco(id, l, session.name);
  if (erro) return NextResponse.json({ error: erro }, { status: 400 });
  const afetadas = await fichasQueUsam(id);
  return NextResponse.json({
    ok: true,
    afetadas: afetadas.map((f) => ({ id: f.id, nome: f.nome, cmv: f.calculo.cmv, status: f.calculo.status, precoSugerido: f.calculo.precoSugerido })),
  }, { status: 201 });
}
