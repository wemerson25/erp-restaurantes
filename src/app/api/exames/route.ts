import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listarSituacaoAso } from "@/lib/exames-db";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  return NextResponse.json(await listarSituacaoAso());
}
