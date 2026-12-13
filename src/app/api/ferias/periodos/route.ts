import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFeriasColumns } from "@/lib/ferias-setup";
import { calcularPeriodos, type FeriasPeriodoInput } from "@/lib/ferias-periodos";

export type { PeriodoInfo } from "@/lib/ferias-periodos";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFeriasColumns();

  const { searchParams } = new URL(req.url);
  const restauranteId = searchParams.get("restauranteId");
  const statusFiltro = searchParams.get("status");
  // ?funcionarioId=X&todos=1 → todos os períodos de um colaborador (usado no cadastro de férias)
  const funcionarioId = searchParams.get("funcionarioId");
  const todos = searchParams.get("todos") === "1";

  const funcionarios = await prisma.funcionario.findMany({
    where: funcionarioId
      ? { id: funcionarioId }
      : {
          status: { in: ["ATIVO", "FERIAS", "AFASTADO"] },
          ...(restauranteId ? { restauranteId } : {}),
        },
    include: {
      cargo: { select: { nome: true } },
      restaurante: { select: { id: true, nome: true } },
      ferias: { orderBy: { dataInicio: "asc" } },
    },
    orderBy: { nome: "asc" },
  });

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const resultado = funcionarios.map(func => {
    const dataAdm = new Date(func.dataAdmissao);
    dataAdm.setHours(0, 0, 0, 0);

    const periodos = calcularPeriodos(dataAdm, hoje, func.ferias as FeriasPeriodoInput[]);

    // Urgência: mostrar apenas pendentes + ativos + vencidos (não CONCEDIDO passado nem ADQUIRINDO futuro além do atual)
    const periodosRelevantes = todos ? periodos : periodos.filter(p => {
      if (p.status === "CONCEDIDO") return false;
      if (p.status === "ADQUIRINDO" && p.numero > 1) {
        // Show current ADQUIRINDO only if no other period is pending
        const temPendente = periodos.some(x => ["VENCIDO","VENCENDO","ADQUIRIDO","PARCIAL"].includes(x.status));
        return !temPendente;
      }
      return true;
    });

    const ultimasFerias = func.ferias
      .filter(f => f.status === "CONCLUIDA" && new Date(f.dataFim) <= hoje)
      .sort((a, b) => new Date(b.dataFim).getTime() - new Date(a.dataFim).getTime())[0];

    const statusMaisUrgente = periodosRelevantes[0]?.status ?? "ADQUIRINDO";

    return {
      funcionario: {
        id: func.id,
        nome: func.nome,
        matricula: func.matricula,
        dataAdmissao: func.dataAdmissao,
        cargo: func.cargo,
        restaurante: func.restaurante,
        status: func.status,
      },
      periodos: periodosRelevantes,
      statusMaisUrgente,
      ultimasFerias: ultimasFerias
        ? { dataInicio: ultimasFerias.dataInicio, dataFim: ultimasFerias.dataFim, diasCorridos: ultimasFerias.diasCorridos }
        : null,
    };
  });

  const filtrado = statusFiltro
    ? resultado.filter(r => r.periodos.some(p => p.status === statusFiltro))
    : resultado;

  // Sort by urgency: VENCIDO → VENCENDO → ADQUIRIDO → PARCIAL → ADQUIRINDO
  const ordem = { VENCIDO: 0, VENCENDO: 1, ADQUIRIDO: 2, PARCIAL: 3, ADQUIRINDO: 4, CONCEDIDO: 5 };
  filtrado.sort((a, b) => (ordem[a.statusMaisUrgente as keyof typeof ordem] ?? 5) - (ordem[b.statusMaisUrgente as keyof typeof ordem] ?? 5));

  return NextResponse.json(filtrado);
}
