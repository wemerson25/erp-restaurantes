import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listarFichas, salvarFicha, validarFicha } from "@/lib/cmv-db";

// Fichas técnicas com o CMV calculado.
// GET ?restauranteId=&inativas=1
// POST { nome, tipo, ehBase, categoria, restauranteId, precoVenda, porcoes, margemSeguranca, rendimento, unidadeRendimento,
//        modoPreparo, itens: [{ insumoId, quantidade, unidade, fatorCorrecao? }] }
export async function GET(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(await listarFichas({ restauranteId: sp.get("restauranteId"), incluirInativas: sp.get("inativas") === "1" }));
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const f = await validarFicha(await req.json(), null);
  if (typeof f === "string") return NextResponse.json({ error: f }, { status: 400 });
  const id = await salvarFicha(null, f);
  return NextResponse.json({ id }, { status: 201 });
}
