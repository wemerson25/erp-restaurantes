import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { dispararEvento } from "@/lib/notificacao-config";
import { registrarAuditoria } from "@/lib/audit";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const { restauranteTrabalhoId, restauranteContratacaoId, motivo } = await req.json();

  if (!restauranteTrabalhoId && !restauranteContratacaoId) {
    return NextResponse.json({ error: "Informe ao menos uma unidade de destino" }, { status: 400 });
  }

  const atual = await prisma.funcionario.findUnique({
    where: { id },
    include: { cargo: { select: { nome: true } } },
  });
  if (!atual) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  const origemTrabalhoId = atual.restauranteId;
  const origemContratacaoId = atual.restauranteContratacaoId ?? atual.restauranteId;

  const mudaTrabalho = !!restauranteTrabalhoId && restauranteTrabalhoId !== origemTrabalhoId;
  const mudaContratacao = !!restauranteContratacaoId && restauranteContratacaoId !== origemContratacaoId;

  if (!mudaTrabalho && !mudaContratacao) {
    return NextResponse.json({ error: "Selecione uma unidade diferente da atual" }, { status: 400 });
  }

  const [origemTrabalho, origemContratacao, destinoTrabalho, destinoContratacao] = await Promise.all([
    prisma.restaurante.findUnique({ where: { id: origemTrabalhoId }, select: { nome: true } }),
    prisma.restaurante.findUnique({ where: { id: origemContratacaoId }, select: { nome: true } }),
    mudaTrabalho ? prisma.restaurante.findUnique({ where: { id: restauranteTrabalhoId }, select: { nome: true } }) : null,
    mudaContratacao ? prisma.restaurante.findUnique({ where: { id: restauranteContratacaoId }, select: { nome: true } }) : null,
  ]);

  const funcionario = await prisma.funcionario.update({
    where: { id },
    data: {
      ...(mudaTrabalho ? { restauranteId: restauranteTrabalhoId } : {}),
      ...(mudaContratacao ? { restauranteContratacaoId } : {}),
    },
    omit: { senhaPortal: true },
    include: {
      restaurante: { select: { nome: true } },
      restauranteContratacao: { select: { nome: true } },
      cargo: { select: { nome: true } },
    },
  });

  const historico = [];
  if (mudaTrabalho) {
    historico.push(prisma.transferenciaUnidade.create({
      data: {
        funcionarioId: id,
        restauranteOrigemId: origemTrabalhoId,
        restauranteDestinoId: restauranteTrabalhoId,
        tipo: "TRABALHO",
        motivo: motivo || null,
      },
    }));
  }
  if (mudaContratacao) {
    historico.push(prisma.transferenciaUnidade.create({
      data: {
        funcionarioId: id,
        restauranteOrigemId: origemContratacaoId,
        restauranteDestinoId: restauranteContratacaoId,
        tipo: "CONTRATACAO",
        motivo: motivo || null,
      },
    }));
  }
  await Promise.all(historico);

  const linhas = [`🔄 *Transferência de Unidade*\n`, `Colaborador: *${funcionario.nome}*`, `Cargo: ${atual.cargo.nome}`];
  if (mudaTrabalho) {
    linhas.push(`Unidade de trabalho: ${origemTrabalho?.nome ?? "—"} → *${destinoTrabalho?.nome ?? "—"}*`);
  }
  if (mudaContratacao) {
    linhas.push(`Unidade de contratação: ${origemContratacao?.nome ?? "—"} → *${destinoContratacao?.nome ?? "—"}*`);
  }
  if (motivo) linhas.push(`Motivo: ${motivo}`);
  linhas.push(`\n_RH — Grupo Ykedin_`);
  await dispararEvento("TRANSFERENCIA", linhas.join("\n"));

  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "Funcionario", entidadeId: id, acao: "ALTERAR", resumo: `Transferência: trabalha em ${funcionario.restaurante.nome}${funcionario.restauranteContratacao ? ` · contratado por ${funcionario.restauranteContratacao.nome}` : ""}` });
  return NextResponse.json(funcionario);
}
