import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppText, sleep } from "@/lib/whatsapp";
import { getAniversarioConfig, markAniversarioEnviado } from "@/lib/aniversario-notif-config";
import { todayBRT, todayStrBRT, dataHojeBRT } from "@/lib/brt";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isTest = req.nextUrl.searchParams.get("test") === "true";
  const config = await getAniversarioConfig();

  // All date comparisons use BRT timezone
  const { month: todayMonth, day: todayDay } = todayBRT();
  const todayStr = todayStrBRT();
  const dataHoje = dataHojeBRT();

  if (!isTest) {
    if (!config.ativo) {
      return NextResponse.json({ ok: true, enviados: 0, message: "Notificação de aniversário desativada" });
    }
    // Check hour: config is BRT — compare against current BRT hour
    const nowHourBRT = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }));
    const [hrBRT] = config.horaDisparo.split(":").map(Number);
    if (nowHourBRT !== hrBRT) {
      return NextResponse.json({ ok: true, enviados: 0, message: `Fora do horário (${config.horaDisparo} BRT)` });
    }
    if (config.ultimoEnvio === todayStr) {
      return NextResponse.json({ ok: true, enviados: 0, message: "Já enviado hoje" });
    }
  }

  const funcionarios = await prisma.funcionario.findMany({
    where: { status: "ATIVO" },
    select: {
      nome: true, telefone: true, dataNascimento: true,
      cargo:       { select: { nome: true } },
      restaurante: { select: { nome: true } },
    },
  });

  type Aniv = { nome: string; telefone: string | null; cargo: string; restaurante: string };

  const aniversariantes: Aniv[] = isTest
    ? [{ nome: "Colaborador Exemplo", telefone: null, cargo: "Cargo Teste", restaurante: "Restaurante Teste" }]
    : funcionarios
        .filter((f) => {
          // Compare birth date in BRT to avoid off-by-one at midnight
          const brtStr = new Date(f.dataNascimento).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
          const [, m, d] = brtStr.split("-").map(Number);
          return d === todayDay && m === todayMonth;
        })
        .map((f) => ({ nome: f.nome, telefone: f.telefone ?? null, cargo: f.cargo.nome, restaurante: f.restaurante.nome }));

  if (aniversariantes.length === 0) {
    return NextResponse.json({ ok: true, enviados: 0, message: "Nenhum aniversário hoje" });
  }

  // Build {lista} substitution
  const lista = aniversariantes.length === 1
    ? `*${aniversariantes[0].nome}* (${aniversariantes[0].cargo} — ${aniversariantes[0].restaurante})`
    : aniversariantes.map((a) => `• *${a.nome}* — ${a.cargo} (${a.restaurante})`).join("\n");

  const msgGestores = config.templateGestores
    .replace(/\{lista\}/g, lista)
    .replace(/\{data\}/g, dataHoje);

  // Resolve recipients
  let gestores: { nome: string; telefone: string }[];
  if (config.gestorIds.length > 0) {
    const ph = config.gestorIds.map(() => "?").join(",");
    gestores = await prisma.$queryRawUnsafe<{ nome: string; telefone: string }[]>(
      `SELECT nome, telefone FROM "Gestor" WHERE ativo=1 AND id IN (${ph}) AND telefone IS NOT NULL AND telefone != ''`,
      ...config.gestorIds,
    );
  } else {
    gestores = await prisma.$queryRawUnsafe<{ nome: string; telefone: string }[]>(
      `SELECT nome, telefone FROM "Gestor" WHERE ativo=1 AND telefone IS NOT NULL AND telefone != ''`,
    );
  }

  const enviados: string[] = [];
  const erros:    string[] = [];

  for (const g of gestores) {
    const r = await sendWhatsAppText(g.telefone, msgGestores);
    if (r.ok) { enviados.push(`gestor:${g.nome}`); await sleep(1200); }
    else erros.push(`${g.nome}: ${r.error}`);
  }

  if (!isTest && config.enviarColaborador) {
    for (const a of aniversariantes) {
      if (!a.telefone) continue;
      const msg = config.templateColaborador.replace(/\{nome\}/g, a.nome);
      const r = await sendWhatsAppText(a.telefone, msg);
      if (r.ok) { enviados.push(`colaborador:${a.nome}`); await sleep(1200); }
      else erros.push(`${a.nome}: ${r.error}`);
    }
  }

  if (!isTest) await markAniversarioEnviado(todayStr);

  return NextResponse.json({
    ok: true, enviados: enviados.length, detalhes: enviados, erros,
    aniversariantes: aniversariantes.map((a) => a.nome),
  });
}
