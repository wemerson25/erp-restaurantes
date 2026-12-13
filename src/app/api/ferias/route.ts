import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFeriasColumns } from "@/lib/ferias-setup";
import { dispararEvento } from "@/lib/notificacao-config";
import { fmtBRT } from "@/lib/brt";
import { calcularPeriodos } from "@/lib/ferias-periodos";
import { registrarAuditoria } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFeriasColumns();

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");

  const ferias = await prisma.ferias.findMany({
    where: status ? { status } : {},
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
    orderBy: { dataInicio: "asc" },
  });

  return NextResponse.json(ferias);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFeriasColumns();

  const data = await req.json();
  const dataInicio = new Date(data.dataInicio);
  const dataFim = new Date(data.dataFim);
  const diasCorridos = Math.ceil((dataFim.getTime() - dataInicio.getTime()) / 86400000) + 1;

  if (!(diasCorridos > 0)) {
    return NextResponse.json({ error: "Data fim deve ser após a data início" }, { status: 400 });
  }

  const diasVendidos = Math.max(0, Math.min(10, 30 - diasCorridos, Number(data.diasVendidos) || 0));
  // Período aquisitivo de referência escolhido pelo RH (ex.: férias de 2021 tiradas em 2023).
  // Vazio = automático: desconta do período mais vencido com saldo.
  const periodoReferencia = Number(data.periodoReferencia) > 0 ? Number(data.periodoReferencia) : null;

  const ferias = await prisma.ferias.create({
    data: {
      funcionarioId: data.funcionarioId,
      dataInicio,
      dataFim,
      diasCorridos,
      diasVendidos,
      periodoReferencia,
      // registro retroativo (férias já gozadas): o cron só avança AGENDADA → EM_ANDAMENTO
      // quando hoje está dentro do período, então férias passadas já entram concluídas
      status: dataFim.getTime() < Date.now() - 86400000 ? "CONCLUIDA" : "AGENDADA",
      observacoes: data.observacoes,
    },
    include: {
      funcionario: {
        select: {
          nome: true, matricula: true, dataAdmissao: true,
          restaurante: { select: { nome: true } },
          ferias: { select: { id: true, dataInicio: true, dataFim: true, diasCorridos: true, diasVendidos: true, status: true, periodoReferencia: true } },
        },
      },
    },
  });

  // Onde essas férias foram descontadas e se estão fora do período normal (depois do prazo concessivo)
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const adm = new Date(ferias.funcionario.dataAdmissao); adm.setHours(0, 0, 0, 0);
  const periodos = calcularPeriodos(adm, hoje, ferias.funcionario.ferias);
  const alocacoes = periodos.flatMap((p) => p.ferias.filter((f) => f.id === ferias.id).map((f) => ({ periodo: p.label, numero: p.numero, dias: f.diasNoPeriodo, foraDoPrazo: f.foraDoPrazo })));
  const foraDoNormal = alocacoes.some((a) => a.foraDoPrazo);

  const linhas = [
    `📅 *Férias Agendadas*\n`,
    `Colaborador: *${ferias.funcionario.nome}*`,
    `Restaurante: ${ferias.funcionario.restaurante.nome}`,
    `Período: *${fmtBRT(dataInicio)} → ${fmtBRT(dataFim)}* (${diasCorridos} dias)`,
    ...(alocacoes.length ? [`Referente a: ${alocacoes.map((a) => a.periodo).join(" + ")}`] : []),
    ...(foraDoNormal ? [`⚠️ Fora do período normal (depois do prazo concessivo)`] : []),
    `\n_RH — Grupo Ykedin_`,
  ];
  // registro retroativo não avisa os gestores — é só regularização de histórico
  if (ferias.status === "AGENDADA") await dispararEvento("FERIAS_AGENDADA", linhas.join("\n"));

  await registrarAuditoria({ usuario: session.name, funcionarioId: ferias.funcionarioId, entidade: "Ferias", entidadeId: ferias.id, acao: "CRIAR", resumo: `Férias ${ferias.dataInicio.toISOString().slice(0, 10)} a ${ferias.dataFim.toISOString().slice(0, 10)} (${ferias.diasCorridos} dias${ferias.diasVendidos ? ` + ${ferias.diasVendidos} vendidos` : ""}) — ${ferias.status}` });
  const { funcionario, ...resto } = ferias;
  return NextResponse.json(
    { ...resto, funcionario: { nome: funcionario.nome, matricula: funcionario.matricula, restaurante: funcionario.restaurante }, alocacoes, foraDoNormal },
    { status: 201 },
  );
}
