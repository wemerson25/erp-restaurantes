import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dispararEvento } from "@/lib/notificacao-config";
import { getConfigsBanco, getLancamentos, resumirBanco } from "@/lib/banco-horas";
import { fmtHoras } from "@/lib/folha-calculo";

export const maxDuration = 60;

/** Cron semanal (segunda): saldo do banco de horas vencido ou vencendo em 30 dias. */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const cfgs = [...(await getConfigsBanco()).values()].filter((c) => c.ativo);
  if (cfgs.length === 0) return NextResponse.json({ ok: true, enviados: 0 });

  const funcs = await prisma.funcionario.findMany({ where: { id: { in: cfgs.map((c) => c.funcionarioId) } }, select: { id: true, nome: true } });
  const linhas: string[] = [];
  for (const c of cfgs) {
    const r = resumirBanco(await getLancamentos(c.funcionarioId), c.prazoMeses);
    if (r.vencidas <= 0 && r.vencendo30 <= 0) continue;
    const nome = funcs.find((f) => f.id === c.funcionarioId)?.nome ?? c.funcionarioId;
    linhas.push(`👤 *${nome}* — saldo ${fmtHoras(r.saldo)}`);
    if (r.vencidas > 0) linhas.push(`   🔴 ${fmtHoras(r.vencidas)} VENCIDAS — pagar como HE na próxima folha`);
    if (r.vencendo30 > 0) linhas.push(`   🟡 ${fmtHoras(r.vencendo30)} vencem em até 30 dias — programar folga`);
  }
  if (linhas.length === 0) return NextResponse.json({ ok: true, enviados: 0 });

  const msg = [`⏱️ *Banco de Horas — saldos vencendo*\n`, ...linhas, `\n_RH — Grupo Ykedin_`].join("\n");
  if (!dryRun) await dispararEvento("BANCO_HORAS_VENCENDO", msg);
  return NextResponse.json({ ok: true, enviados: dryRun ? 0 : 1, preview: dryRun ? msg : undefined });
}
