import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { detectOcorrencia, getHorarioDoDia } from "@/lib/schedule";
import { calcularDiaPonto } from "@/lib/ponto-calculo";
import { criarVerificadorFeriadoLegal } from "@/lib/feriados";
import { ensurePontoColumns } from "@/lib/ponto-setup";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const { searchParams } = new URL(req.url);
  const funcionarioId = searchParams.get("funcionarioId");
  const dataInicio = searchParams.get("dataInicio");
  const dataFim = searchParams.get("dataFim");

  const registros = await prisma.registroPonto.findMany({
    where: {
      ...(funcionarioId ? { funcionarioId } : {}),
      ...(dataInicio && dataFim
        ? { data: { gte: new Date(dataInicio), lte: new Date(dataFim) } }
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
    orderBy: { data: "desc" },
  });

  return NextResponse.json(registros);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const body = await req.json();
  const toDate = (v: unknown) => (v ? new Date(v as string) : null);

  const dataDate = new Date(body.data);
  const e1 = toDate(body.entrada);
  const s1 = toDate(body.saida1);
  const e2 = toDate(body.entrada2);
  const s2 = toDate(body.saidaAlmoco);
  const e3 = toDate(body.retornoAlmoco);
  const s3 = toDate(body.saida);

  const funcionario = await prisma.funcionario.findUnique({
    where: { id: body.funcionarioId },
    select: { restaurante: { select: { nome: true } } },
  });
  const restauranteNome = funcionario?.restaurante?.nome ?? "";

  const [horario, feriados] = await Promise.all([
    getHorarioDoDia(body.funcionarioId, dataDate),
    prisma.feriado.findMany(),
  ]);
  const ehFeriado = criarVerificadorFeriadoLegal(feriados);

  const isFolga = body.ocorrencia === "FOLGA";
  const isAtestado = body.ocorrencia === "ATESTADO" || body.ocorrencia === "ATESTADO_MEDICO";
  const isFeriado = ehFeriado(dataDate);

  const resultado = calcularDiaPonto(
    { entrada: e1, saida1: s1, entrada2: e2, saidaAlmoco: s2, retornoAlmoco: e3, saida: s3 },
    horario,
    { isFolga, isFeriado, isAtestado },
  );

  const ocorrencia = body.ocorrencia && body.ocorrencia !== "NORMAL"
    ? body.ocorrencia
    : detectOcorrencia(e1 ?? undefined, dataDate, resultado.horasTrabalhadas, restauranteNome);

  const payload = {
    funcionarioId: body.funcionarioId,
    data: dataDate,
    entrada: e1,
    saida1: s1,
    entrada2: e2,
    saidaAlmoco: s2,
    retornoAlmoco: e3,
    saida: s3,
    horasTrabalhadas: resultado.horasTrabalhadas,
    horasExtras: resultado.horasExtras,
    horasNormais: resultado.horasNormais,
    horasFaltas: resultado.horasFaltas,
    horasNoturnas: resultado.horasNoturnas,
    horasExtraNoturnas: resultado.horasExtraNoturnas,
    ocorrencia,
    justificativa: body.justificativa,
  };

  const existing = await prisma.registroPonto.findFirst({
    where: { funcionarioId: body.funcionarioId, data: dataDate },
  });

  const registro = existing
    ? await prisma.registroPonto.update({
        where: { id: existing.id },
        data: payload,
        include: { funcionario: { select: { nome: true, matricula: true } } },
      })
    : await prisma.registroPonto.create({
        data: payload,
        include: { funcionario: { select: { nome: true, matricula: true } } },
      });

  return NextResponse.json(registro, { status: 201 });
}
