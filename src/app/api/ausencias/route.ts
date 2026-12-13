import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/audit";

async function ensureAnexoColumn() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "Ausencia" ADD COLUMN anexo TEXT`);
  } catch { /* column already exists */ }
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAnexoColumn();

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const tipo = searchParams.get("tipo");
  const funcionarioId = searchParams.get("funcionarioId");

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (tipo) where.tipo = tipo;
  if (funcionarioId) where.funcionarioId = funcionarioId;

  const ausencias = await prisma.ausencia.findMany({
    where,
    include: {
      funcionario: {
        select: {
          nome: true,
          matricula: true,
          cargo: { select: { nome: true } },
          restaurante: { select: { nome: true } },
        },
      },
    },
    orderBy: { dataInicio: "desc" },
  });

  const ids = ausencias.map(() => "?").join(",");
  let temAnexoSet = new Set<string>();
  if (ausencias.length > 0) {
    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "Ausencia" WHERE id IN (${ids}) AND anexo IS NOT NULL AND anexo != ''`,
      ...ausencias.map(a => a.id)
    );
    temAnexoSet = new Set(rows.map(r => r.id));
  }
  return NextResponse.json(ausencias.map(a => ({ ...a, temAnexo: temAnexoSet.has(a.id) })));
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureAnexoColumn();

  try {
    const data = await req.json();

    if (!data.funcionarioId) {
      return NextResponse.json({ error: "Funcionário é obrigatório" }, { status: 400 });
    }
    if (!data.dataInicio || !data.dataFim) {
      return NextResponse.json({ error: "Datas de início e fim são obrigatórias" }, { status: 400 });
    }

    const dataInicio = new Date(data.dataInicio);
    const dataFim = new Date(data.dataFim);

    if (isNaN(dataInicio.getTime()) || isNaN(dataFim.getTime())) {
      return NextResponse.json({ error: "Datas inválidas" }, { status: 400 });
    }
    if (dataFim < dataInicio) {
      return NextResponse.json({ error: "Data fim deve ser após data início" }, { status: 400 });
    }

    const diasAfastamento = Math.ceil((dataFim.getTime() - dataInicio.getTime()) / 86400000) + 1;

    const ausencia = await prisma.ausencia.create({
      data: {
        funcionarioId: data.funcionarioId,
        tipo: data.tipo,
        dataInicio,
        dataFim,
        diasAfastamento,
        motivo: data.motivo || null,
        descricao: data.descricao || null,
        status: data.status || "PENDENTE",
        observacoes: data.observacoes || null,
      },
      include: {
        funcionario: { select: { nome: true, matricula: true } },
      },
    });

    if (data.anexo) {
      await prisma.$executeRawUnsafe(`UPDATE "Ausencia" SET anexo=? WHERE id=?`, data.anexo, ausencia.id);
    }

    const TIPOS_AFASTAMENTO = ["ATESTADO_MEDICO", "ATESTADO_ACOMPANHANTE", "LICENCA_MEDICA", "LICENCA_MATERNIDADE", "LICENCA_PATERNIDADE"];
    if (TIPOS_AFASTAMENTO.includes(data.tipo)) {
      await prisma.registroPonto.deleteMany({
        where: { funcionarioId: data.funcionarioId, data: { gte: dataInicio, lte: dataFim } },
      });
    }

    await registrarAuditoria({ usuario: session.name, funcionarioId: ausencia.funcionarioId, entidade: "Ausencia", entidadeId: ausencia.id, acao: "CRIAR", resumo: `${ausencia.tipo} ${ausencia.dataInicio.toISOString().slice(0, 10)} a ${ausencia.dataFim.toISOString().slice(0, 10)}` });
    return NextResponse.json({ ...ausencia, temAnexo: !!data.anexo }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erro interno";
    console.error("[POST /api/ausencias]", e);
    return NextResponse.json({ error: "Erro ao registrar afastamento", detail: msg }, { status: 500 });
  }
}
