import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { detectOcorrencia, getHorarioDoDia, type HorarioDoDia } from "@/lib/schedule";
import { calcularDiaPonto } from "@/lib/ponto-calculo";
import { criarVerificadorFeriadoLegal } from "@/lib/feriados";
import { ensurePontoColumns } from "@/lib/ponto-setup";

const PRESERVE_OCORRENCIA = new Set(["FOLGA", "FALTA", "ATESTADO", "ATESTADO_MEDICO"]);

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const { funcionarioId, month } = await req.json() as { funcionarioId: string; month?: string };
  if (!funcionarioId) return NextResponse.json({ error: "funcionarioId obrigatório" }, { status: 400 });

  let dataFilter: { gte: Date; lte: Date } | undefined;
  if (month) {
    const [y, m] = month.split("-").map(Number);
    dataFilter = { gte: new Date(y, m - 1, 1), lte: new Date(y, m, 0, 23, 59, 59) };
  }

  const [registros, feriados] = await Promise.all([
    prisma.registroPonto.findMany({
      where: { funcionarioId, ...(dataFilter ? { data: dataFilter } : {}) },
      include: { funcionario: { select: { restaurante: { select: { nome: true } } } } },
    }),
    prisma.feriado.findMany(),
  ]);

  const ehFeriado = criarVerificadorFeriadoLegal(feriados);

  // Jornada prevista só varia por dia da semana (0-6) pra um mesmo colaborador — cacheia.
  const horarioCache = new Map<number, HorarioDoDia>();
  async function horarioDoDia(data: Date): Promise<HorarioDoDia> {
    const diaSemana = data.getUTCDay();
    if (!horarioCache.has(diaSemana)) {
      horarioCache.set(diaSemana, await getHorarioDoDia(funcionarioId, data));
    }
    return horarioCache.get(diaSemana)!;
  }

  let updated = 0;
  let preservados = 0;
  for (const rec of registros) {
    if (rec.origemImportacao === "SECULLUM") { preservados++; continue; } // valores prontos do relógio — não recalcula

    const isFolga = rec.ocorrencia === "FOLGA";
    const isAtestado = rec.ocorrencia === "ATESTADO" || rec.ocorrencia === "ATESTADO_MEDICO";
    const isFeriado = ehFeriado(rec.data);

    const horario = await horarioDoDia(rec.data);
    const resultado = calcularDiaPonto(
      {
        entrada: rec.entrada, saida1: rec.saida1, entrada2: rec.entrada2,
        saidaAlmoco: rec.saidaAlmoco, retornoAlmoco: rec.retornoAlmoco, saida: rec.saida,
      },
      horario,
      { isFolga, isFeriado, isAtestado },
    );

    const ocorrencia = rec.ocorrencia && PRESERVE_OCORRENCIA.has(rec.ocorrencia)
      ? rec.ocorrencia
      : detectOcorrencia(rec.entrada ?? undefined, rec.data, resultado.horasTrabalhadas, rec.funcionario.restaurante.nome);

    await prisma.registroPonto.update({
      where: { id: rec.id },
      data: {
        horasTrabalhadas: resultado.horasTrabalhadas,
        horasExtras: resultado.horasExtras,
        horasNormais: resultado.horasNormais,
        horasFaltas: resultado.horasFaltas,
        horasNoturnas: resultado.horasNoturnas,
        horasExtraNoturnas: resultado.horasExtraNoturnas,
        ocorrencia,
      },
    });
    updated++;
  }

  return NextResponse.json({ updated, preservados });
}
