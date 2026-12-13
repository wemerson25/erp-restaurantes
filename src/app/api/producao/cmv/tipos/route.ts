import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listarTipos, salvarTipos } from "@/lib/cmv-db";

// Tipos de CMV com meta e limite crítico (%). PUT [{ codigo?, nome, meta, critico, bebida }] grava a lista inteira.
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  return NextResponse.json(await listarTipos());
}

export async function PUT(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const b = await req.json();
  if (!Array.isArray(b)) return NextResponse.json({ error: "Envie a lista de tipos" }, { status: 400 });
  const erro = await salvarTipos(b);
  if (erro) return NextResponse.json({ error: erro }, { status: 400 });
  return NextResponse.json(await listarTipos());
}
