import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dispararEvento } from "@/lib/notificacao-config";
import { desligarFuncionario } from "@/lib/desvincular-funcionario";
import { calcularAvisoPrevio } from "@/lib/aviso-previo";
import { todayStrBRT } from "@/lib/brt";
import { sleep } from "@/lib/whatsapp";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";

export const maxDuration = 60;

// "Hoje" como meia-noite UTC do dia calendário em Brasília — bate exatamente com o formato
// em que dataInicio/dataFim/dataDemissao são gravados (vêm de <input type="date">, que o JS
// interpreta como meia-noite UTC), então as comparações abaixo são exatas por dia, sem
// gambiarra de fuso.
function hojeUtcMidnight() {
  return new Date(todayStrBRT() + "T00:00:00.000Z");
}

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureFuncionarioColumns();

  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const hoje = hojeUtcMidnight();

  const feriasIniciadas: string[] = [];
  const feriasFinalizadas: string[] = [];
  const avisosFinalizados: string[] = [];

  // ─── Férias que começam hoje ────────────────────────────────────────────
  const feriasParaIniciar = await prisma.ferias.findMany({
    where: { status: "AGENDADA", dataInicio: { lte: hoje }, dataFim: { gte: hoje } },
    include: { funcionario: { select: { id: true, nome: true, status: true } } },
  });
  for (const f of feriasParaIniciar) {
    if (f.funcionario.status !== "ATIVO") continue; // não sobrescreve AVISO_PREVIO/AFASTADO
    feriasIniciadas.push(f.funcionario.nome);
    if (!dryRun) {
      await prisma.ferias.update({ where: { id: f.id }, data: { status: "EM_ANDAMENTO" } });
      await prisma.funcionario.update({ where: { id: f.funcionarioId }, data: { status: "FERIAS" } });
    }
  }

  // ─── Férias que terminaram ──────────────────────────────────────────────
  const feriasParaFinalizar = await prisma.ferias.findMany({
    where: { status: "EM_ANDAMENTO", dataFim: { lt: hoje } },
    include: { funcionario: { select: { id: true, nome: true, status: true } } },
  });
  for (const f of feriasParaFinalizar) {
    if (f.funcionario.status !== "FERIAS") continue;
    feriasFinalizadas.push(f.funcionario.nome);
    if (!dryRun) {
      await prisma.ferias.update({ where: { id: f.id }, data: { status: "CONCLUIDA" } });
      await prisma.funcionario.update({ where: { id: f.funcionarioId }, data: { status: "ATIVO" } });
    }
  }

  // ─── Aviso prévio que terminou → inativa de verdade ─────────────────────
  const emAviso = await prisma.funcionario.findMany({
    where: { status: "AVISO_PREVIO" },
    select: {
      id: true, nome: true, dataAdmissao: true, dataDemissao: true, tipoDemissao: true,
      restaurante: { select: { nome: true } },
    },
  });
  for (const f of emAviso) {
    if (!f.dataDemissao || !f.tipoDemissao) continue;
    const ap = calcularAvisoPrevio(f.dataAdmissao, f.dataDemissao, f.tipoDemissao);
    if (!ap.dataFim || ap.dataFim.getTime() > hoje.getTime()) continue;

    avisosFinalizados.push(f.nome);
    if (!dryRun) {
      await prisma.funcionario.update({ where: { id: f.id }, data: { status: "DEMITIDO" } });
      await desligarFuncionario(f.id);
      const msg = [
        `✅ *Aviso Prévio Finalizado*\n`,
        `Colaborador: *${f.nome}*`,
        `Restaurante: ${f.restaurante.nome}`,
        `Último dia de trabalho: *${ap.dataFim.toLocaleDateString("pt-BR", { timeZone: "UTC" })}*`,
        `Colaborador inativado no sistema.`,
        `\n_RH — Grupo Ykedin_`,
      ].join("\n");
      await dispararEvento("DEMISSAO", msg);
      await sleep(300);
    }
  }

  return NextResponse.json({
    ok: true,
    dryRun,
    feriasIniciadas: feriasIniciadas.length,
    feriasFinalizadas: feriasFinalizadas.length,
    avisosFinalizados: avisosFinalizados.length,
    detalhes: { feriasIniciadas, feriasFinalizadas, avisosFinalizados },
  });
}
