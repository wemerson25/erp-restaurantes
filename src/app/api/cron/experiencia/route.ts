import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dispararEvento } from "@/lib/notificacao-config";
import { todayStrBRT, fmtBRT } from "@/lib/brt";

export const maxDuration = 60;

const DIA = 24 * 60 * 60 * 1000;
/** Avisa 7 dias antes e na véspera de cada vencimento (30/60/90 dias da admissão). */
const ANTECEDENCIAS = [7, 1];

/**
 * Cron diário: alerta automático de vencimento do período de experiência.
 * Antes dependia de alguém clicar em "Enviar WhatsApp" no sino e só pegava quem
 * vencia exatamente dali a 7 dias — se ninguém clicasse naquele dia, passava batido.
 * Destinatários configuráveis em Configurações → evento PERIODO_EXPERIENCIA.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";

  // dataAdmissao é gravada como meia-noite UTC do dia digitado
  const hoje = new Date(todayStrBRT() + "T00:00:00.000Z");
  const limite = new Date(hoje.getTime() - 95 * DIA);

  const funcs = await prisma.funcionario.findMany({
    where: { status: { in: ["ATIVO", "FERIAS"] }, dataAdmissao: { gte: limite, lte: hoje } },
    select: { nome: true, dataAdmissao: true, cargo: { select: { nome: true } }, restaurante: { select: { nome: true } } },
    orderBy: { nome: "asc" },
  });

  const itens: { nome: string; linha: string; dias: number }[] = [];
  for (const f of funcs) {
    const adm = new Date(f.dataAdmissao);
    const admDia = Date.UTC(adm.getUTCFullYear(), adm.getUTCMonth(), adm.getUTCDate());
    const diasDesde = Math.round((hoje.getTime() - admDia) / DIA);
    for (const p of [1, 2, 3]) {
      const faltam = p * 30 - diasDesde;
      if (!ANTECEDENCIAS.includes(faltam)) continue;
      const vence = new Date(admDia + p * 30 * DIA);
      const acao = p === 3 ? "fim do contrato de experiência — efetivar ou rescindir" : "renovar ou rescindir";
      itens.push({
        nome: f.nome,
        dias: faltam,
        linha: [
          `👤 *${f.nome}*`,
          `   ${f.cargo.nome} | ${f.restaurante.nome}`,
          `   Admissão: ${fmtBRT(adm, { day: "2-digit", month: "2-digit", year: "numeric" })}`,
          `   *${p}º período* vence ${faltam === 1 ? "*AMANHÃ*" : `em ${faltam} dias`} (*${fmtBRT(vence, { day: "2-digit", month: "2-digit", year: "numeric" })}*) — ${acao}`,
        ].join("\n"),
      });
    }
  }

  if (itens.length === 0) return NextResponse.json({ ok: true, enviados: 0, itens: [] });

  itens.sort((a, b) => a.dias - b.dias);
  const msg = [
    `⏰ *Período de Experiência — vencimentos próximos*\n`,
    ...itens.map((i) => i.linha + "\n"),
    `⚠️ Decidir antes do vencimento: se o colaborador continuar trabalhando após o prazo sem decisão, o contrato passa a ser por prazo indeterminado.`,
    `\n_RH — Grupo Ykedin_`,
  ].join("\n");

  if (!dryRun) await dispararEvento("PERIODO_EXPERIENCIA", msg);
  return NextResponse.json({ ok: true, enviados: dryRun ? 0 : 1, itens: itens.map((i) => `${i.nome} (${i.dias}d)`), preview: dryRun ? msg : undefined });
}
