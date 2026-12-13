import { NextRequest, NextResponse } from "next/server";
import { dispararEvento } from "@/lib/notificacao-config";
import { listarSituacaoAso } from "@/lib/exames-db";
import { LABEL_EXAME } from "@/lib/exames";

export const maxDuration = 60;

const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * Cron diário: ASO vencendo em 30 dias, em 7 dias e vencendo hoje.
 * Às segundas também lista quem está com ASO vencido ou sem nenhum ASO cadastrado.
 * Destinatários: Configurações → evento ASO_VENCENDO.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const lista = await listarSituacaoAso();

  const vencendo = lista.filter((c) => c.dias != null && [30, 7, 0].includes(c.dias));
  const segunda = new Date().getUTCDay() === 1;
  const pendentes = segunda ? lista.filter((c) => c.situacao === "VENCIDO" || c.situacao === "SEM_ASO") : [];
  if (vencendo.length === 0 && pendentes.length === 0) return NextResponse.json({ ok: true, enviados: 0 });

  const linhas = [`🩺 *Exames Ocupacionais (ASO)*\n`];
  if (vencendo.length) {
    linhas.push(`*Vencendo:*`);
    for (const c of vencendo) {
      linhas.push(`👤 *${c.nome}* — ${c.cargo} | ${c.restaurante}`);
      linhas.push(`   ${c.ultimoTipo ? LABEL_EXAME[c.ultimoTipo] : "ASO"} vence ${c.dias === 0 ? "*HOJE*" : `em *${c.dias} dias*`} (${fmt(c.validade!)})`);
    }
    linhas.push("");
  }
  if (pendentes.length) {
    linhas.push(`*Pendências (resumo semanal):*`);
    for (const c of pendentes) {
      linhas.push(`• ${c.nome} — ${c.situacao === "SEM_ASO" ? "sem ASO cadastrado" : `vencido desde ${fmt(c.validade!)}`}`);
    }
    linhas.push("");
  }
  linhas.push(`⚠️ Trabalhar com ASO vencido gera multa na fiscalização (NR-7). Agendar o periódico com a clínica.`);
  linhas.push(`\n_RH — Grupo Ykedin_`);
  const msg = linhas.join("\n");

  if (!dryRun) await dispararEvento("ASO_VENCENDO", msg);
  return NextResponse.json({ ok: true, enviados: dryRun ? 0 : 1, vencendo: vencendo.length, pendentes: pendentes.length, preview: dryRun ? msg : undefined });
}
