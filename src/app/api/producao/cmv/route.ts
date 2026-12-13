import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { painelCompleto } from "@/lib/cmv-db";

// Tudo para a tela de CMV numa leitura só: fichas calculadas, insumos (com custo das bases) e tipos.
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  return NextResponse.json(await painelCompleto());
}
