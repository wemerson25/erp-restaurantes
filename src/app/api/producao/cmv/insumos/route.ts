import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listarInsumos, salvarInsumo, validarInsumo } from "@/lib/cmv-db";

// Insumos do CMV. GET ?inativos=1 · POST { nome, categoria, unidade: kg|L|un, fatorCorrecao }
export async function GET(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  return NextResponse.json(await listarInsumos(req.nextUrl.searchParams.get("inativos") === "1"));
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const i = validarInsumo(await req.json());
  if (typeof i === "string") return NextResponse.json({ error: i }, { status: 400 });
  await salvarInsumo(null, i);
  return NextResponse.json({ ok: true }, { status: 201 });
}
