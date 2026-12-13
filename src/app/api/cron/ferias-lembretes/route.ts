import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dispararEvento } from "@/lib/notificacao-config";
import { ensureFeriasColumns } from "@/lib/ferias-setup";
import { sleep } from "@/lib/whatsapp";
import { fmtBRT, todayStrBRT } from "@/lib/brt";

export const maxDuration = 60;

function daysBetween(a: Date, b: Date) {
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureFeriasColumns();

  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";

  const today = new Date(todayStrBRT() + "T00:00:00-03:00");
  const em30dias = new Date(today); em30dias.setUTCDate(em30dias.getUTCDate() + 30);
  const em2dias  = new Date(today); em2dias.setUTCDate(em2dias.getUTCDate() + 2);

  const [pendentesAviso, pendentesPagamento] = await Promise.all([
    prisma.ferias.findMany({
      where: {
        status: "AGENDADA",
        lembrete30Enviado: false,
        dataInicio: { gte: today, lte: em30dias },
      },
      include: { funcionario: { select: { nome: true, restaurante: { select: { nome: true } } } } },
    }),
    prisma.ferias.findMany({
      where: {
        status: "AGENDADA",
        lembretePagamentoEnviado: false,
        dataInicio: { gte: today, lte: em2dias },
      },
      include: { funcionario: { select: { nome: true, restaurante: { select: { nome: true } } } } },
    }),
  ]);

  const enviados: string[] = [];
  const erros: string[] = [];

  for (const f of pendentesAviso) {
    const dias = daysBetween(today, new Date(f.dataInicio));
    const msg = [
      `🔔 *Lembrete: Avisar Colaborador sobre Férias*\n`,
      `Colaborador: *${f.funcionario.nome}*`,
      `Restaurante: ${f.funcionario.restaurante.nome}`,
      `Início das férias: *${fmtBRT(f.dataInicio)}* (em ${dias} dia${dias === 1 ? "" : "s"})`,
      `\nPor favor, avise o(a) colaborador(a) com antecedência.`,
      `\n_RH — Grupo Ykedin_`,
    ].join("\n");

    if (!dryRun) {
      await dispararEvento("FERIAS_LEMBRETE_AVISO", msg);
      await prisma.ferias.update({ where: { id: f.id }, data: { lembrete30Enviado: true } });
      await sleep(500);
    }
    enviados.push(`aviso:${f.funcionario.nome}`);
  }

  for (const f of pendentesPagamento) {
    const dias = daysBetween(today, new Date(f.dataInicio));
    const msg = [
      `💰 *Lembrete: Pagamento de Férias*\n`,
      `Colaborador: *${f.funcionario.nome}*`,
      `Restaurante: ${f.funcionario.restaurante.nome}`,
      `Início das férias: *${fmtBRT(f.dataInicio)}* (em ${dias} dia${dias === 1 ? "" : "s"})`,
      `\nO pagamento das férias deve ser feito com antecedência mínima de 2 dias do início.`,
      `\n_RH — Grupo Ykedin_`,
    ].join("\n");

    if (!dryRun) {
      await dispararEvento("FERIAS_LEMBRETE_PAGAMENTO", msg);
      await prisma.ferias.update({ where: { id: f.id }, data: { lembretePagamentoEnviado: true } });
      await sleep(500);
    }
    enviados.push(`pagamento:${f.funcionario.nome}`);
  }

  return NextResponse.json({ ok: true, enviados: enviados.length, detalhes: enviados, erros, dryRun });
}
