import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureProducaoTables } from "@/lib/producao-setup";

type Row = {
  id: string;
  pratoId: string;
  pratoNome: string;
  categoria: string;
  tempoAlvoMinutos: number;
  tempoMinutos: number;
  inicio: string | Date;
  responsavel: string | null;
  mesa: string | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const media = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
const mediana = (arr: number[]) => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export async function GET(req: NextRequest) {
  await ensureProducaoTables();
  const restaurante = req.nextUrl.searchParams.get("restaurante");
  const pratoId = req.nextUrl.searchParams.get("pratoId");
  // desde/ate: ISO UTC (conversão de fuso já feita no cliente), delimitam por r.inicio
  const desde = req.nextUrl.searchParams.get("desde");
  const ate = req.nextUrl.searchParams.get("ate");

  const where: string[] = [`r.status='CONCLUIDO'`, `r.tempoMinutos IS NOT NULL`];
  const values: unknown[] = [];
  if (restaurante) { where.push(`r.restaurante=?`); values.push(restaurante); }
  if (desde) { where.push(`r.inicio>=?`); values.push(desde); }
  if (ate) { where.push(`r.inicio<=?`); values.push(ate); }

  const rows = await prisma.$queryRawUnsafe<Row[]>(
    `
    SELECT r.id, r.pratoId, p.nome as pratoNome, p.categoria, p.tempoAlvoMinutos,
           r.tempoMinutos, r.inicio, r.responsavel, r.mesa
    FROM "RegistroTempoPrato" r
    JOIN "Prato" p ON p.id = r.pratoId
    WHERE ${where.join(" AND ")}
    ORDER BY r.inicio ASC
    `,
    ...values,
  );

  // ─── Agregação por prato ───────────────────────────────────────────────
  const porPrato = new Map<string, { nome: string; categoria: string; alvo: number; tempos: number[] }>();
  for (const r of rows) {
    if (!porPrato.has(r.pratoId)) {
      porPrato.set(r.pratoId, { nome: r.pratoNome, categoria: r.categoria, alvo: r.tempoAlvoMinutos, tempos: [] });
    }
    porPrato.get(r.pratoId)!.tempos.push(r.tempoMinutos);
  }

  const pratos = Array.from(porPrato.entries()).map(([id, p]) => {
    const mediaMinutos = media(p.tempos);
    const desvioPercent = p.alvo > 0 ? ((mediaMinutos - p.alvo) / p.alvo) * 100 : 0;
    return {
      pratoId: id,
      nome: p.nome,
      categoria: p.categoria,
      tempoAlvoMinutos: p.alvo,
      mediaMinutos: round1(mediaMinutos),
      minMinutos: round1(Math.min(...p.tempos)),
      maxMinutos: round1(Math.max(...p.tempos)),
      registros: p.tempos.length,
      desvioPercent: Math.round(desvioPercent),
    };
  });

  const mediaGeral = rows.length ? round1(media(rows.map((r) => r.tempoMinutos))) : 0;

  // ─── Ranking por desvio da meta (mais acima do tempo alvo) ──────────────
  const ranking = [...pratos]
    .filter((p) => p.tempoAlvoMinutos > 0)
    .sort((a, b) => b.desvioPercent - a.desvioPercent)
    .slice(0, 10);

  // ─── Maiores e menores tempos absolutos (independente de meta) ─────────
  const comRegistrosMinimos = pratos.filter((p) => p.registros >= 1);
  const maioresTempos = [...comRegistrosMinimos].sort((a, b) => b.mediaMinutos - a.mediaMinutos).slice(0, 8);
  const menoresTempos = [...comRegistrosMinimos].sort((a, b) => a.mediaMinutos - b.mediaMinutos).slice(0, 8);

  // ─── Média por categoria ─────────────────────────────────────────────
  const porCategoria = new Map<string, number[]>();
  for (const r of rows) {
    if (!porCategoria.has(r.categoria)) porCategoria.set(r.categoria, []);
    porCategoria.get(r.categoria)!.push(r.tempoMinutos);
  }
  const categorias = Array.from(porCategoria.entries())
    .map(([categoria, tempos]) => ({ categoria, mediaMinutos: round1(media(tempos)), registros: tempos.length }))
    .sort((a, b) => b.mediaMinutos - a.mediaMinutos);

  // ─── Série diária (dentro do período filtrado, últimos 31 dias no máx) ──
  const porDia = new Map<string, number[]>();
  for (const r of rows) {
    const dia = new Date(r.inicio).toISOString().slice(0, 10);
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia)!.push(r.tempoMinutos);
  }
  const dias = Array.from(porDia.keys()).sort().slice(-31);
  const serieDiaria = dias.map((dia) => ({
    dia,
    mediaMinutos: round1(media(porDia.get(dia)!)),
    registros: porDia.get(dia)!.length,
  }));

  // ─── Recomendações (regras simples, sem IA) ─────────────────────────────
  const recomendacoes: string[] = [];

  for (const p of pratos) {
    if (p.tempoAlvoMinutos <= 0 || p.registros < 3) continue;
    if (p.mediaMinutos > p.tempoAlvoMinutos * 1.2) {
      recomendacoes.push(
        `"${p.nome}" está ${p.desvioPercent}% acima da meta (${p.mediaMinutos}min vs ${p.tempoAlvoMinutos}min de alvo) — considere revisar o mise en place ou dividir etapas de preparo.`,
      );
    }
  }

  const agora = Date.now();
  const seteDiasMs = 7 * 24 * 60 * 60 * 1000;
  for (const [pratoId2, p] of porPrato.entries()) {
    if (p.tempos.length < 6) continue;
    const registrosPrato = rows.filter((r) => r.pratoId === pratoId2);
    const recentes = registrosPrato.filter((r) => agora - new Date(r.inicio).getTime() <= seteDiasMs).map((r) => r.tempoMinutos);
    const anteriores = registrosPrato
      .filter((r) => {
        const diff = agora - new Date(r.inicio).getTime();
        return diff > seteDiasMs && diff <= seteDiasMs * 2;
      })
      .map((r) => r.tempoMinutos);
    if (recentes.length >= 2 && anteriores.length >= 2) {
      const mediaRecente = media(recentes);
      const mediaAnterior = media(anteriores);
      if (mediaRecente > mediaAnterior * 1.15) {
        recomendacoes.push(
          `"${p.nome}" vem piorando: média subiu de ${round1(mediaAnterior)}min para ${round1(mediaRecente)}min na última semana — vale investigar o que mudou (equipe, fornecedor, volume de pedidos).`,
        );
      }
    }
  }

  // ─── Detalhe do prato selecionado (drill-down) ──────────────────────────
  let pratoDetalhe = null;
  if (pratoId && porPrato.has(pratoId)) {
    const p = porPrato.get(pratoId)!;
    const registrosPrato = rows
      .filter((r) => r.pratoId === pratoId)
      .slice()
      .reverse()
      .slice(0, 50)
      .map((r) => ({
        id: r.id, inicio: r.inicio, tempoMinutos: round1(r.tempoMinutos),
        responsavel: r.responsavel, mesa: r.mesa,
      }));
    pratoDetalhe = {
      pratoId, nome: p.nome, categoria: p.categoria, tempoAlvoMinutos: p.alvo,
      mediaMinutos: round1(media(p.tempos)),
      medianaMinutos: round1(mediana(p.tempos)),
      minMinutos: round1(Math.min(...p.tempos)),
      maxMinutos: round1(Math.max(...p.tempos)),
      registros: registrosPrato,
      totalRegistros: p.tempos.length,
    };
  }

  return NextResponse.json({
    mediaGeral,
    totalRegistros: rows.length,
    pratos: pratos.sort((a, b) => a.nome.localeCompare(b.nome)),
    ranking,
    maioresTempos,
    menoresTempos,
    categorias,
    serieDiaria,
    recomendacoes,
    pratoDetalhe,
  });
}
