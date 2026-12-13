import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { calcularFolhaCompetencia } from "@/lib/folha-competencia";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { fmtHoras } from "@/lib/folha-calculo";
import { creditarFolha } from "@/lib/banco-horas";
import { registrarAuditoria } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { searchParams } = new URL(req.url);
  const competencia = searchParams.get("competencia");
  const restauranteId = searchParams.get("restauranteId");
  const tipos = searchParams.get("tipo")?.split(",").filter(Boolean);
  const ano = searchParams.get("ano");

  const folhas = await prisma.folhaPagamento.findMany({
    where: {
      ...(competencia ? { competencia } : {}),
      ...(ano ? { competencia: { startsWith: `${ano}-` } } : {}),
      ...(tipos?.length ? { tipo: { in: tipos } } : {}),
      ...(restauranteId
        ? { funcionario: { restauranteId } }
        : {}),
    },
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
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(folhas);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { competencia, restauranteId } = await req.json();
  if (!/^\d{4}-\d{2}$/.test(competencia ?? "")) {
    return NextResponse.json({ error: "Competência inválida (use AAAA-MM)" }, { status: 400 });
  }

  // Horista: horas do ponto × valor/hora + DSR · Mensalista: salário (proporcional se admitido/demitido no mês).
  // Ambos: + horas extras do ponto, rubricas, salário-família e dedução de IRRF por dependente.
  // Inclui quem está de férias ou cumprindo aviso (antes só ATIVO entrava e eles ficavam sem folha).
  // Quem tem o vínculo terminando DENTRO do mês recebe o saldo de salário na rescisão, não aqui.
  const { itens: todos } = await calcularFolhaCompetencia(competencia, {
    restauranteId, status: ["ATIVO", "FERIAS", "AVISO_PREVIO"], incluirDesligadosNoMes: true,
  });
  const [y, m] = competencia.split("-").map(Number);
  const fimMes = new Date(Date.UTC(y, m, 0));
  const paraRescisao = todos.filter((it) => it.fimVinculo && it.fimVinculo <= fimMes);
  const itens = todos.filter((it) => !paraRescisao.includes(it));

  const folhas = await Promise.all(
    itens.map(async (it) => {
      const existing = await prisma.folhaPagamento.findFirst({
        where: { funcionarioId: it.funcionarioId, competencia, tipo: "MENSAL" },
      });
      if (existing) return existing;

      const r = it.resultado;
      const obs: string[] = [];
      if (it.horasBanco > 0) obs.push(`${fmtHoras(it.horasBanco)} de HE 50% creditadas no banco de horas (não pagas)`);
      if (it.horasPagasBanco > 0) obs.push(`${fmtHoras(it.horasPagasBanco)} do banco de horas pagas como HE 50%`);
      const ddmm = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
      if (it.diasFeriasNoMes > 0 && !r.horista) obs.push(`${it.diasFeriasNoMes} dia(s) de férias no mês (pagos no recibo de férias)`);
      if (it.diasFalta.length) obs.push(`Faltas injustificadas descontadas: ${it.diasFalta.map(ddmm).join(", ")}`);
      if (it.diasSemBatida.length) obs.push(`⚠ verificar — dias sem batida (não descontados): ${it.diasSemBatida.map(ddmm).join(", ")}`);
      if (it.horasAtrasoPonto > 0) obs.push(`⚠ ${fmtHoras(it.horasAtrasoPonto)} de atraso/saída antecipada no ponto (não descontado)`);
      if (r.horista) {
        obs.push(`Horista: ${r.horasConsideradas}h × R$ ${r.valorHora.toFixed(2)} + DSR R$ ${r.dsr.toFixed(2)}`);
        if (it.estimado) obs.push("sem ponto no mês — horas estimadas pelo horário de trabalho");
        if (r.valorHoraDerivado) obs.push("⚠ cadastro com salário mensal: hora calculada como salário ÷ 220 — informe o valor da hora no cadastro");
      }
      if (r.salarioFamilia > 0) obs.push(`Salário-família R$ ${r.salarioFamilia.toFixed(2)}`);

      if (it.horasBanco > 0) await creditarFolha(it.funcionarioId, competencia, it.horasBanco, session.name);
      return prisma.folhaPagamento.create({
        data: {
          funcionarioId: it.funcionarioId,
          competencia,
          salarioBruto: r.salarioBruto,
          horasExtras: r.horasExtras,
          valorHorasExtras: r.valorHorasExtras,
          descontoINSS: r.descontoINSS,
          descontoIRRF: r.descontoIRRF,
          valorFGTS: r.valorFGTS,
          outrosDescontos: r.descontoFaltas,
          outrosBeneficios: it.totalIndenizatorio,
          salarioFamilia: r.salarioFamilia,
          salarioLiquido: r.salarioLiquido,
          tipo: "MENSAL",
          detalhes: JSON.stringify(r.rubricas),
          status: "PENDENTE",
          observacoes: obs.length ? obs.join(" · ") : undefined,
        },
      });
    })
  );

  await registrarAuditoria({ usuario: session.name, entidade: "Folha", acao: "CRIAR", resumo: `Folha mensal ${competencia} gerada (${folhas.length} colaboradores)` });
  return NextResponse.json({ geradas: folhas.length, paraRescisao: paraRescisao.map((it) => it.nome) }, { status: 201 });
}
