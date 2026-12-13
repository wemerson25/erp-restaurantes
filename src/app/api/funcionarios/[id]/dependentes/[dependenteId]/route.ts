import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { PARENTESCO_OPTIONS } from "@/lib/folha-calculo";

const PARENTESCOS = new Set(PARENTESCO_OPTIONS.map((p) => p.value));

type Ctx = { params: Promise<{ id: string; dependenteId: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id, dependenteId } = await params;
  const body = await req.json();

  const data: Record<string, unknown> = {};
  if (body.nome !== undefined) data.nome = String(body.nome).trim();
  if (body.cpf !== undefined) data.cpf = String(body.cpf ?? "").replace(/\D/g, "") || null;
  if (body.dataNascimento !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.dataNascimento)) return NextResponse.json({ error: "Data inválida" }, { status: 400 });
    data.dataNascimento = new Date(body.dataNascimento);
  }
  if (body.parentesco !== undefined && PARENTESCOS.has(body.parentesco)) data.parentesco = body.parentesco;
  if (body.invalido !== undefined) data.invalido = !!body.invalido;
  if (body.deduzIrrf !== undefined) data.deduzIrrf = !!body.deduzIrrf;

  const r = await prisma.dependente.updateMany({ where: { id: dependenteId, funcionarioId: id }, data });
  if (r.count === 0) return NextResponse.json({ error: "Dependente não encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id, dependenteId } = await params;
  await prisma.dependente.deleteMany({ where: { id: dependenteId, funcionarioId: id } });
  return NextResponse.json({ ok: true });
}
