import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureBeneficioExtraTable } from "@/lib/beneficio-extra-setup";
import { dispararEvento } from "@/lib/notificacao-config";
import { agruparFolgasExtra, chaveGrupoExtra, motivoBase } from "@/lib/folga-extra-grupo";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    await ensureBeneficioExtraTable();

    const { id } = await params;
    const { dataUso } = await req.json();

    if (!dataUso)
      return NextResponse.json({ error: "dataUso obrigatório" }, { status: 400 });

    const folga = await prisma.folgaBeneficioExtra.update({
      where: { id },
      data: {
        dataUso: new Date(`${dataUso}T12:00:00Z`),
        status: "UTILIZADA",
      },
      include: {
        funcionario: { select: { nome: true, telefone: true, restaurante: { select: { nome: true } } } },
      },
    });

    // Saldo do grupo (folgas de vários dias com o mesmo motivo)
    const irmas = await prisma.folgaBeneficioExtra.findMany({
      where: { funcionarioId: folga.funcionarioId },
      select: { id: true, funcionarioId: true, motivo: true, status: true },
    });
    const grupo = agruparFolgasExtra(irmas).find((g) => g.chave === chaveGrupoExtra(folga.funcionarioId, folga.motivo));

    const dataFormatada = new Date(`${dataUso}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC" });
    const msg = [
      `🎁 *Folga Benefício Registrada*\n`,
      `Colaborador: *${folga.funcionario.nome}*`,
      `Restaurante: ${folga.funcionario.restaurante.nome}`,
      `Folga: *${motivoBase(folga.motivo)}*`,
      `Data de uso: *${dataFormatada}*`,
      ...(grupo && grupo.total > 1 ? [`Restam: *${grupo.disponiveis.length} de ${grupo.total}*`] : []),
      `\n_RH — Grupo Ykedin_`,
    ].join("\n");
    await dispararEvento("FOLGA_USADA", msg, folga.funcionario.telefone ?? undefined);

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao registrar uso", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    await ensureBeneficioExtraTable();

    const { id } = await params;
    const { motivo, dataConcessao, dataValidade, dataUso, observacoes } = await req.json();

    if (!motivo || !dataConcessao)
      return NextResponse.json({ error: "Motivo e data de concessão são obrigatórios" }, { status: 400 });

    const atual = await prisma.folgaBeneficioExtra.findUnique({ where: { id } });
    if (!atual) return NextResponse.json({ error: "Folga não encontrada" }, { status: 404 });

    // Folga cancelada (desligamento) mantém o status; nas demais, a data de uso define o status
    const status = atual.status === "CANCELADA" ? "CANCELADA" : dataUso ? "UTILIZADA" : "DISPONIVEL";

    await prisma.folgaBeneficioExtra.update({
      where: { id },
      data: {
        motivo,
        dataConcessao: new Date(`${dataConcessao}T12:00:00Z`),
        dataValidade: dataValidade ? new Date(`${dataValidade}T12:00:00Z`) : null,
        dataUso: dataUso ? new Date(`${dataUso}T12:00:00Z`) : null,
        observacoes: observacoes || null,
        status,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao editar folga", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    await ensureBeneficioExtraTable();

    const { id } = await params;
    await prisma.folgaBeneficioExtra.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao excluir folga", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
