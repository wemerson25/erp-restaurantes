import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { desativarInsumo, salvarInsumo, validarInsumo } from "@/lib/cmv-db";

// PUT edita · PATCH { ativo } ativa/desativa (o histórico de preços fica)
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const i = validarInsumo(await req.json());
  if (typeof i === "string") return NextResponse.json({ error: i }, { status: 400 });
  const erro = await salvarInsumo(id, i);
  if (erro) return NextResponse.json({ error: erro }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const { ativo } = await req.json();
  await desativarInsumo(id, ativo !== false);
  return NextResponse.json({ ok: true });
}
