import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { excluirLancamento } from "@/lib/cmv-db";

// Exclui um lançamento de preço feito errado.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  await excluirLancamento(id);
  return NextResponse.json({ ok: true });
}
