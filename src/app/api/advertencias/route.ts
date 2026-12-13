import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureAdvertenciaColumns } from "@/lib/advertencia-setup";
import { registrarAuditoria } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAdvertenciaColumns();

  const { searchParams } = new URL(req.url);
  const funcionarioId = searchParams.get("funcionarioId");
  const tipo = searchParams.get("tipo");

  const where: Record<string, unknown> = {};
  if (funcionarioId) where.funcionarioId = funcionarioId;
  if (tipo) where.tipo = tipo;

  const advertencias = await prisma.advertencia.findMany({
    where,
    include: {
      funcionario: {
        select: {
          nome: true, matricula: true,
          cargo: { select: { nome: true } },
          restaurante: { select: { nome: true } },
        },
      },
    },
    orderBy: { data: "desc" },
  });

  return NextResponse.json(
    advertencias.map(({ documento, ...a }) => ({ ...a, temDocumento: !!documento })),
  );
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAdvertenciaColumns();

  try {
    const data = await req.json();
    if (!data.funcionarioId) return NextResponse.json({ error: "Funcionário é obrigatório" }, { status: 400 });
    if (!data.tipo)          return NextResponse.json({ error: "Tipo é obrigatório" }, { status: 400 });
    if (!data.motivo)        return NextResponse.json({ error: "Motivo é obrigatório" }, { status: 400 });
    if (!data.data)          return NextResponse.json({ error: "Data é obrigatória" }, { status: 400 });

    const advertencia = await prisma.advertencia.create({
      data: {
        funcionarioId: data.funcionarioId,
        tipo: data.tipo,
        motivo: data.motivo,
        descricao: data.descricao || "",
        data: new Date(data.data),
        documento: data.documento || null,
      },
      include: { funcionario: { select: { nome: true, matricula: true } } },
    });

    const { documento, ...resto } = advertencia;
    await registrarAuditoria({ usuario: session.name, funcionarioId: advertencia.funcionarioId, entidade: "Advertencia", entidadeId: advertencia.id, acao: "CRIAR", resumo: `${advertencia.tipo}: ${advertencia.motivo}` });
    return NextResponse.json({ ...resto, temDocumento: !!documento }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: "Erro ao registrar advertência", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
