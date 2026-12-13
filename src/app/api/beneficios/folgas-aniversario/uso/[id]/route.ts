import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { validateFolgaDay } from "@/lib/feriados";
import { registrarAuditoria } from "@/lib/audit";

/** Edita a data de uma folga benefício anual já registrada (move também o FOLGA_B do ponto). */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    const { id } = await params;
    const { data: novaData } = await req.json();
    if (!novaData || !/^\d{4}-\d{2}-\d{2}$/.test(novaData))
      return NextResponse.json({ error: "Data inválida" }, { status: 400 });

    const uso = await prisma.usoFolgaAniversario.findUnique({
      where: { id },
      include: { folgaAniversario: { include: { usos: true } } },
    });
    if (!uso) return NextResponse.json({ error: "Registro não encontrado" }, { status: 404 });

    const dataAntiga = uso.data.toISOString().slice(0, 10);
    if (dataAntiga === novaData) return NextResponse.json({ ok: true, aviso: null });

    const funcionarioId = uso.folgaAniversario.funcionarioId;
    if (uso.folgaAniversario.usos.some((u) => u.id !== id && u.data.toISOString().slice(0, 10) === novaData))
      return NextResponse.json({ error: "Já existe outra folga registrada nessa data" }, { status: 400 });

    const feriados = await prisma.feriado.findMany({ select: { data: true, recorrente: true } });
    const validation = validateFolgaDay(novaData, feriados.map((f) => ({ data: f.data.toISOString(), recorrente: f.recorrente })));
    const aviso = validation.valid ? null : validation.reason ?? "Data fora da regra estabelecida.";

    const pontoNovo = await prisma.registroPonto.findFirst({
      where: { funcionarioId, data: { gte: new Date(`${novaData}T00:00:00Z`), lte: new Date(`${novaData}T23:59:59Z`) } },
    });

    await prisma.$transaction([
      prisma.usoFolgaAniversario.update({ where: { id }, data: { data: new Date(`${novaData}T12:00:00Z`) } }),
      // Tira o FOLGA_B do dia antigo
      prisma.registroPonto.deleteMany({
        where: {
          funcionarioId, ocorrencia: "FOLGA_B",
          data: { gte: new Date(`${dataAntiga}T00:00:00Z`), lte: new Date(`${dataAntiga}T23:59:59Z`) },
        },
      }),
      // Marca o dia novo (mesma lógica do registro original)
      ...(pontoNovo
        ? [prisma.registroPonto.update({
            where: { id: pontoNovo.id },
            data: { ocorrencia: "FOLGA_B", entrada: null, saida1: null, entrada2: null, saidaAlmoco: null, retornoAlmoco: null, saida: null, horasTrabalhadas: 0, horasExtras: 0 },
          })]
        : [prisma.registroPonto.create({
            data: { funcionarioId, data: new Date(`${novaData}T00:00:00Z`), ocorrencia: "FOLGA_B", horasTrabalhadas: 0, horasExtras: 0 },
          })]),
    ]);

    await registrarAuditoria({ usuario: session.name, funcionarioId, entidade: "FolgaAnual", entidadeId: id, acao: "ALTERAR", resumo: `Folga anual movida de ${dataAntiga} para ${novaData}${aviso ? " (fora da regra)" : ""}` });
    return NextResponse.json({ ok: true, aviso });
  } catch (e) {
    return NextResponse.json({ error: "Erro interno", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;
  const uso = await prisma.usoFolgaAniversario.findUnique({
    where: { id },
    include: { folgaAniversario: true },
  });
  if (!uso) return NextResponse.json({ error: "Registro não encontrado" }, { status: 404 });

  const dateStr = uso.data.toISOString().slice(0, 10);

  await prisma.$transaction([
    prisma.usoFolgaAniversario.delete({ where: { id } }),
    prisma.folgaAniversario.update({
      where: { id: uso.folgaAniversarioId },
      data: { folgasUsadas: { decrement: 1 } },
    }),
  ]);

  // Remove the FOLGA_B ponto record for that date
  await prisma.registroPonto.deleteMany({
    where: {
      funcionarioId: uso.folgaAniversario.funcionarioId,
      data: new Date(`${dateStr}T00:00:00`),
      ocorrencia: "FOLGA_B",
    },
  });

  return NextResponse.json({ ok: true });
}
