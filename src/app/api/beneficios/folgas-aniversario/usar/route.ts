import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { validateFolgaDay } from "@/lib/feriados";
import { dispararEvento } from "@/lib/notificacao-config";

function addYears(date: Date, years: number) {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    const { funcionarioId, anoReferencia, data: dateStr } = await req.json();
    if (!funcionarioId || !anoReferencia || !dateStr)
      return NextResponse.json({ error: "funcionarioId, anoReferencia e data são obrigatórios" }, { status: 400 });

    // Find employee to compute benefit dates
    const funcionario = await prisma.funcionario.findUnique({
      where: { id: funcionarioId },
      select: { dataAdmissao: true, nome: true, telefone: true, restaurante: { select: { nome: true } } },
    });
    if (!funcionario)
      return NextResponse.json({ error: "Funcionário não encontrado" }, { status: 404 });

    const adm = new Date(funcionario.dataAdmissao);
    const dataConcessao = addYears(adm, anoReferencia);
    const dataValidade = addYears(adm, anoReferencia + 1);
    const today = new Date();

    if (dataConcessao > today)
      return NextResponse.json({ error: "Benefício ainda não foi concedido" }, { status: 400 });
    if (dataValidade <= today)
      return NextResponse.json({ error: "Benefício expirado" }, { status: 400 });

    // Find or create the FolgaAniversario record
    let benefit = await prisma.folgaAniversario.findFirst({
      where: { funcionarioId, anoReferencia },
      include: { usos: true },
    });
    if (!benefit) {
      benefit = await prisma.folgaAniversario.create({
        data: { funcionarioId, anoReferencia, dataConcessao, dataValidade, folgasUsadas: 0 },
        include: { usos: true },
      });
    }

    if (benefit.folgasUsadas >= 2)
      return NextResponse.json({ error: "Todas as folgas já foram utilizadas" }, { status: 400 });

    // Dia da semana + feriado: fora da regra é permitido, mas sinalizado (aviso)
    const feriados = await prisma.feriado.findMany({ select: { data: true, recorrente: true } });
    const feriadosLite = feriados.map((f) => ({ data: f.data.toISOString(), recorrente: f.recorrente }));
    const validation = validateFolgaDay(dateStr, feriadosLite);
    const aviso = validation.valid ? null : validation.reason ?? "Data fora da regra estabelecida.";

    const dataDate = new Date(`${dateStr}T12:00:00Z`);

    const duplicateUso = benefit.usos.find(
      (u) => new Date(u.data).toISOString().slice(0, 10) === dateStr
    );
    if (duplicateUso)
      return NextResponse.json({ error: "Já existe uma folga registrada nessa data" }, { status: 400 });

    // Busca ponto do dia — verifica tanto meia-noite UTC quanto noon UTC por segurança
    const dataInicioUTC = new Date(`${dateStr}T00:00:00Z`);
    const dataFimUTC    = new Date(`${dateStr}T23:59:59Z`);
    const existingPonto = await prisma.registroPonto.findFirst({
      where: { funcionarioId, data: { gte: dataInicioUTC, lte: dataFimUTC } },
    });

    await prisma.$transaction([
      prisma.usoFolgaAniversario.create({
        data: { folgaAniversarioId: benefit.id, data: dataDate },
      }),
      prisma.folgaAniversario.update({
        where: { id: benefit.id },
        data: { folgasUsadas: { increment: 1 } },
      }),
      ...(existingPonto
        ? [prisma.registroPonto.update({
            where: { id: existingPonto.id },
            data: { ocorrencia: "FOLGA_B", entrada: null, saida1: null, entrada2: null, saidaAlmoco: null, retornoAlmoco: null, saida: null, horasTrabalhadas: 0, horasExtras: 0 },
          })]
        : [prisma.registroPonto.create({
            data: {
              funcionarioId,
              data: new Date(`${dateStr}T00:00:00Z`),
              ocorrencia: "FOLGA_B",
              horasTrabalhadas: 0,
              horasExtras: 0,
            },
          })]),
    ]);

    const dataFormatada = new Date(`${dateStr}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC" });
    const msg = [
      `🎁 *Folga Benefício Registrada*\n`,
      `Colaborador: *${funcionario.nome}*`,
      `Restaurante: ${funcionario.restaurante.nome}`,
      `Folga: *Benefício Anual — ${anoReferencia}º ano de empresa*`,
      `Data de uso: *${dataFormatada}*`,
      ...(aviso ? [`⚠️ _Exceção: ${aviso}_`] : []),
      `\n_RH — Grupo Ykedin_`,
    ].join("\n");
    await dispararEvento("FOLGA_USADA", msg, funcionario.telefone ?? undefined);

    return NextResponse.json({ ok: true, aviso });
  } catch (e) {
    return NextResponse.json({ error: "Erro interno", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
