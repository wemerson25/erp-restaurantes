import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;
  const data = await req.json();
  const cargo = await prisma.cargo.update({
    where: { id },
    data: { ...data, salarioBase: parseFloat(data.salarioBase) },
  });
  return NextResponse.json(cargo);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { id } = await params;

  const vinculados = await prisma.funcionario.count({ where: { cargoId: id } });
  if (vinculados > 0) {
    return NextResponse.json(
      { error: `Não é possível excluir: ${vinculados} funcionário${vinculados > 1 ? "s" : ""} vinculado${vinculados > 1 ? "s" : ""} a este cargo.` },
      { status: 409 },
    );
  }

  await prisma.cargo.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
