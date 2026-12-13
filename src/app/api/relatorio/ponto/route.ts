import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { sendWhatsAppText } from "@/lib/whatsapp";

export const maxDuration = 60;

/* ── Types ───────────────────────────────────────────────────────── */
type InsightNivel = "critico" | "atencao" | "info";
type Insight = { texto: string; solucao: string; nivel: InsightNivel };

type FuncData = {
  id: string; nome: string; cargo: string; restaurante: string;
  mesesEmpresa: number;
  // Mês selecionado
  horasExtras: number;
  faltasInjust: number;   // FALTA_INJUSTIFICADA (ausencia) + FALTA (ponto)
  faltasJust: number;     // FALTA_JUSTIFICADA (ausencia)
  atestados: number;      // ATESTADO_MEDICO + ATESTADO_ACOMPANHANTE
  ausencias: number;      // total ausencias registradas
  atrasos: number;        // ATRASO (ponto)
  saidasAnt: number;      // SAIDA_ANTECIPADA (ponto)
  advertencias: number;   // advertências aplicadas no mês
  // Histórico
  advHistTotal: number;         // total all-time advertências
  advHistTemSuspensao: boolean; // já teve SUSPENSAO no histórico
  faltasHist6m: number;         // faltas (inj + ponto) nos últimos 6 meses
  atrasosHist6m: number;        // atrasos nos últimos 6 meses
};

/* ── Escada disciplinar CLT ──────────────────────────────────────── */
function proximaPunicao(d: FuncData): string {
  if (d.advHistTemSuspensao || d.advHistTotal >= 3)
    return "justa causa (Art. 482 CLT) — documentar com jurídico";
  if (d.advHistTotal === 2) return "suspensão de 5 a 15 dias úteis";
  if (d.advHistTotal === 1) return "suspensão de 1 a 3 dias úteis";
  if (d.advertencias >= 1)  return "advertência escrita formal";
  return "advertência verbal documentada";
}

function historico(d: FuncData): string {
  if (d.advHistTotal === 0) return "";
  const s = d.advHistTemSuspensao ? " (inclui suspensão)" : "";
  return ` — histórico: ${d.advHistTotal} advertência${d.advHistTotal > 1 ? "s" : ""}${s}`;
}

/* ── Gerador de insights ─────────────────────────────────────────── */
function generateInsights(d: FuncData): Insight[] {
  const ins: Insight[] = [];
  const np = proximaPunicao(d);
  const hist = historico(d);
  const nivelBase: InsightNivel = d.advHistTemSuspensao || d.advHistTotal >= 3 ? "critico"
    : d.advHistTotal >= 1 ? "atencao" : "info";

  // ── Faltas injustificadas ───────────────────────────────────────
  if (d.faltasInjust >= 5) {
    ins.push({ nivel: "critico", texto: `${d.faltasInjust} faltas injustificadas no mês${hist}`, solucao: `Aplicar ${np} — padrão grave de absenteísmo` });
  } else if (d.faltasInjust >= 3) {
    ins.push({ nivel: d.advHistTotal >= 1 ? "critico" : "atencao", texto: `${d.faltasInjust} faltas injustificadas${hist}`, solucao: `Aplicar ${np}` });
  } else if (d.faltasInjust >= 1) {
    if (d.advHistTotal >= 2) {
      ins.push({ nivel: "critico", texto: `${d.faltasInjust} falta(s) com histórico crítico (${d.advHistTotal} punições)`, solucao: `Avaliar ${np} — reincidência grave` });
    } else if (d.faltasHist6m >= 5) {
      ins.push({ nivel: "atencao", texto: `${d.faltasInjust} falta(s) — padrão nos últimos 6 meses: ${d.faltasHist6m} faltas`, solucao: `Aplicar ${np} — comportamento recorrente` });
    } else {
      ins.push({ nivel: "info", texto: `${d.faltasInjust} falta(s) injustificada(s)`, solucao: "Conversa preventiva + registrar ocorrência" });
    }
  }

  // ── Faltas justificadas (volume alto pode esconder padrão) ──────
  if (d.faltasJust >= 4 && d.faltasHist6m >= 8) {
    ins.push({ nivel: "atencao", texto: `${d.faltasJust} faltas justificadas (padrão: ${d.faltasHist6m} nos últimos 6 meses)`, solucao: "Verificar se há irregularidade na justificativa — solicitar documentação" });
  }

  // ── Atrasos ────────────────────────────────────────────────────
  if (d.atrasos >= 5) {
    ins.push({ nivel: d.advHistTotal >= 1 ? "critico" : "atencao", texto: `${d.atrasos} atrasos no mês${hist}`, solucao: `Aplicar ${np} por descumprimento de horário` });
  } else if (d.atrasos >= 3) {
    ins.push({ nivel: nivelBase === "critico" ? "critico" : "atencao", texto: `${d.atrasos} atrasos no mês`, solucao: `Aplicar advertência verbal documentada — conversa sobre pontualidade` });
  } else if (d.atrasos >= 1 && d.atrasosHist6m >= 6) {
    ins.push({ nivel: "atencao", texto: `${d.atrasos} atraso(s) — padrão crônico: ${d.atrasosHist6m} atrasos em 6 meses`, solucao: `Aplicar ${np} por reincidência em pontualidade` });
  } else if (d.atrasos >= 1 && d.advHistTotal >= 2) {
    ins.push({ nivel: "atencao", texto: `${d.atrasos} atraso(s) com histórico de ${d.advHistTotal} punições`, solucao: "Monitorar rigorosamente — próximo atraso justifica punição mais severa" });
  }

  // ── Saídas antecipadas ─────────────────────────────────────────
  if (d.saidasAnt >= 3) {
    ins.push({ nivel: "atencao", texto: `${d.saidasAnt} saídas antecipadas no mês`, solucao: "Verificar motivo — pode configurar abandono parcial de posto" });
  }

  // ── Advertências aplicadas no mês ─────────────────────────────
  if (d.advertencias >= 1) {
    const novoHist = d.advHistTotal; // já inclui as do mês
    ins.push({
      nivel: novoHist >= 3 ? "critico" : "atencao",
      texto: `${d.advertencias} advertência(s) aplicada(s) neste mês (total histórico: ${novoHist})`,
      solucao: novoHist >= 3
        ? "Histórico suficiente para justa causa — avaliar rescisão com jurídico"
        : `Próxima ocorrência: ${proximaPunicao({ ...d, advHistTotal: novoHist })}`,
    });
  }

  // ── Atestados ─────────────────────────────────────────────────
  if (d.atestados >= 4) {
    ins.push({ nivel: "atencao", texto: `${d.atestados} atestados no mês`, solucao: "Considerar encaminhamento ao INSS ou perícia médica — volume elevado" });
  } else if (d.atestados >= 2) {
    ins.push({ nivel: "info", texto: `${d.atestados} atestados no mês`, solucao: "Verificar condições de trabalho e ergonomia — conversa de acolhimento" });
  }

  // ── Horas extras ──────────────────────────────────────────────
  if (d.horasExtras >= 30) {
    ins.push({ nivel: "atencao", texto: `${Math.round(d.horasExtras)}h extras no mês`, solucao: "Revisar escala com urgência — custo elevado e risco de burnout" });
  } else if (d.horasExtras >= 15) {
    ins.push({ nivel: "info", texto: `${Math.round(d.horasExtras)}h extras`, solucao: "Verificar distribuição de tarefas e necessidade de reforço" });
  }

  // ── Período de experiência com ocorrências ────────────────────
  if (d.mesesEmpresa <= 3 && (d.faltasInjust >= 2 || d.advertencias >= 1)) {
    ins.push({
      nivel: "critico",
      texto: `Em período de experiência (${d.mesesEmpresa}m) com ocorrências graves`,
      solucao: "Não renovar o contrato — dispensar sem ônus ao vencimento do período",
    });
  }

  // ── Histórico crítico sem ocorrência nova (watchlist) ─────────
  if (d.advHistTotal >= 3 && d.faltasInjust === 0 && d.advertencias === 0 && d.atrasos === 0) {
    ins.push({ nivel: "atencao", texto: `Histórico: ${d.advHistTotal} punições anteriores — sem ocorrências neste mês`, solucao: "Monitoramento ativo — qualquer nova ocorrência pode ensejar justa causa" });
  }

  return ins;
}

/* ── GET — gerar relatório ───────────────────────────────────────── */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const mes = req.nextUrl.searchParams.get("mes") ?? new Date().toISOString().slice(0, 7);
  const [y, m] = mes.split("-").map(Number);
  const dataInicio = new Date(y, m - 1, 1);
  const dataFim    = new Date(y, m, 0, 23, 59, 59);

  // Janela de 6 meses para análise de padrão histórico
  const hist6mInicio = new Date(dataInicio);
  hist6mInicio.setMonth(hist6mInicio.getMonth() - 6);

  const [registrosMes, registrosHist, ausencias, advertenciasMes, todasAdv] = await Promise.all([
    // Registros do mês selecionado
    prisma.registroPonto.findMany({
      where: { data: { gte: dataInicio, lte: dataFim } },
      include: {
        funcionario: {
          select: {
            id: true, nome: true, dataAdmissao: true,
            cargo: { select: { nome: true } },
            restaurante: { select: { nome: true } },
          },
        },
      },
    }),
    // Registros históricos (últimos 6 meses, apenas faltas e atrasos)
    prisma.registroPonto.findMany({
      where: {
        data: { gte: hist6mInicio, lt: dataInicio },
        ocorrencia: { in: ["FALTA", "ATRASO"] },
      },
      select: { funcionarioId: true, ocorrencia: true },
    }),
    // Ausências do mês
    prisma.ausencia.findMany({
      where: { dataInicio: { gte: dataInicio, lte: dataFim } },
      include: {
        funcionario: {
          select: {
            id: true, nome: true, dataAdmissao: true,
            cargo: { select: { nome: true } },
            restaurante: { select: { nome: true } },
          },
        },
      },
    }),
    // Advertências do mês
    prisma.advertencia.findMany({
      where: { data: { gte: dataInicio, lte: dataFim } },
      include: {
        funcionario: {
          select: {
            id: true, nome: true, dataAdmissao: true,
            cargo: { select: { nome: true } },
            restaurante: { select: { nome: true } },
          },
        },
      },
    }),
    // Todas as advertências all-time (para escada disciplinar)
    prisma.advertencia.findMany({
      select: { funcionarioId: true, tipo: true },
    }),
  ]);

  // Histórico all-time de advertências por funcionário
  const histAdvCount = new Map<string, number>();
  const histAdvTemSuspensao = new Map<string, boolean>();
  for (const a of todasAdv) {
    histAdvCount.set(a.funcionarioId, (histAdvCount.get(a.funcionarioId) ?? 0) + 1);
    if (/suspen/i.test(a.tipo ?? "")) {
      histAdvTemSuspensao.set(a.funcionarioId, true);
    }
  }

  // Histórico 6 meses de faltas/atrasos
  const hist6mFaltas  = new Map<string, number>();
  const hist6mAtrasos = new Map<string, number>();
  for (const r of registrosHist) {
    if (r.ocorrencia === "FALTA")  hist6mFaltas.set(r.funcionarioId, (hist6mFaltas.get(r.funcionarioId) ?? 0) + 1);
    if (r.ocorrencia === "ATRASO") hist6mAtrasos.set(r.funcionarioId, (hist6mAtrasos.get(r.funcionarioId) ?? 0) + 1);
  }

  const funcMap = new Map<string, FuncData>();

  const ensure = (f: { id: string; nome: string; dataAdmissao: Date; cargo: { nome: string }; restaurante: { nome: string } }) => {
    if (!funcMap.has(f.id)) {
      const meses = Math.max(0, Math.floor((Date.now() - new Date(f.dataAdmissao).getTime()) / (1000 * 60 * 60 * 24 * 30)));
      funcMap.set(f.id, {
        id: f.id, nome: f.nome, cargo: f.cargo.nome, restaurante: f.restaurante.nome,
        mesesEmpresa: meses,
        horasExtras: 0, faltasInjust: 0, faltasJust: 0, atestados: 0,
        ausencias: 0, atrasos: 0, saidasAnt: 0, advertencias: 0,
        advHistTotal: histAdvCount.get(f.id) ?? 0,
        advHistTemSuspensao: histAdvTemSuspensao.get(f.id) ?? false,
        faltasHist6m: hist6mFaltas.get(f.id) ?? 0,
        atrasosHist6m: hist6mAtrasos.get(f.id) ?? 0,
      });
    }
    return funcMap.get(f.id)!;
  };

  // Registros de ponto do mês
  for (const r of registrosMes) {
    const d = ensure(r.funcionario);
    const oc = r.ocorrencia ?? "";
    if (oc === "FALTA")             { d.faltasInjust++; d.faltasHist6m++; }
    if (oc === "ATRASO")            { d.atrasos++; d.atrasosHist6m++; }
    if (oc === "SAIDA_ANTECIPADA")  d.saidasAnt++;
    if ((r.horasExtras ?? 0) > 0)   d.horasExtras += r.horasExtras!;
  }

  // Ausências do mês
  for (const a of ausencias) {
    const d = ensure(a.funcionario);
    d.ausencias++;
    const tipo = a.tipo ?? "";
    if (tipo === "ATESTADO_MEDICO" || tipo === "ATESTADO_ACOMPANHANTE") {
      d.atestados++;
    } else if (tipo === "FALTA_INJUSTIFICADA") {
      d.faltasInjust++;
      d.faltasHist6m++;
    } else if (tipo === "FALTA_JUSTIFICADA") {
      d.faltasJust++;
    }
  }

  // Advertências do mês
  for (const adv of advertenciasMes) {
    const d = ensure(adv.funcionario);
    d.advertencias++;
    // Já contado no advHistTotal (all-time inclui este mês)
  }

  const round1 = (n: number) => Math.round(n * 10) / 10;

  // Agrupar por loja
  const lojas = new Map<string, FuncData[]>();
  for (const d of funcMap.values()) {
    if (!lojas.has(d.restaurante)) lojas.set(d.restaurante, []);
    lojas.get(d.restaurante)!.push(d);
  }

  const porLoja = [...lojas.entries()]
    .map(([restaurante, funcs]) => {
      const cols = funcs
        .map(d => {
          const insights = generateInsights(d);
          const nivel: InsightNivel = insights.some(i => i.nivel === "critico") ? "critico"
            : insights.some(i => i.nivel === "atencao") ? "atencao" : "info";
          return {
            ...d,
            horasExtras: round1(d.horasExtras),
            faltas: d.faltasInjust + d.faltasJust,
            insights,
            nivel,
          };
        })
        // Mostrar quem tem algum evento OU está na watchlist (3+ adv. históricas)
        .filter(d => d.faltasInjust > 0 || d.faltasJust > 0 || d.atestados > 0 ||
                     d.ausencias > 0 || d.atrasos > 0 || d.saidasAnt > 0 ||
                     d.advertencias > 0 || d.horasExtras > 0 || d.advHistTotal >= 3)
        .sort((a, b) => {
          const nv = { critico: 3, atencao: 2, info: 1 };
          return (nv[b.nivel] - nv[a.nivel]) || (b.faltasInjust + b.advertencias * 2) - (a.faltasInjust + a.advertencias * 2);
        });

      return {
        restaurante,
        colaboradores: cols,
        resumo: {
          totalHorasExtras:  round1(funcs.reduce((s, d) => s + d.horasExtras, 0)),
          totalFaltas:       funcs.reduce((s, d) => s + d.faltasInjust + d.faltasJust, 0),
          totalFaltasInj:    funcs.reduce((s, d) => s + d.faltasInjust, 0),
          totalAtestados:    funcs.reduce((s, d) => s + d.atestados, 0),
          totalAusencias:    funcs.reduce((s, d) => s + d.ausencias, 0),
          totalAtrasos:      funcs.reduce((s, d) => s + d.atrasos, 0),
          totalSaidasAnt:    funcs.reduce((s, d) => s + d.saidasAnt, 0),
          totalAdvertencias: funcs.reduce((s, d) => s + d.advertencias, 0),
        },
      };
    })
    .filter(l => l.colaboradores.length > 0)
    .sort((a, b) => a.restaurante.localeCompare(b.restaurante));

  const allFuncs = [...funcMap.values()];
  const top3 = <K extends "horasExtras" | "faltasInjust" | "advertencias" | "atrasos">(key: K) =>
    [...allFuncs].sort((a, b) => b[key] - a[key]).slice(0, 3)
      .filter(d => d[key] > 0)
      .map(d => ({ nome: d.nome, cargo: d.cargo, restaurante: d.restaurante, valor: round1(d[key]) }));

  return NextResponse.json({
    mes,
    porLoja,
    destaques: {
      maisHorasExtras:  top3("horasExtras"),
      maisFaltas:       top3("faltasInjust"),
      maisAdvertencias: top3("advertencias"),
      maisAtrasos:      top3("atrasos"),
    },
  });
}

/* ── POST — enviar relatório via WhatsApp ────────────────────────── */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const body = await req.json() as {
    mes: string; telefones: string[];
    relatorio: {
      porLoja: Array<{
        restaurante: string;
        resumo: { totalHorasExtras: number; totalFaltasInj: number; totalAtestados: number; totalAtrasos: number; totalAdvertencias: number; totalSaidasAnt: number };
        colaboradores: Array<{
          nome: string; horasExtras: number; faltasInjust: number; faltasJust: number;
          atrasos: number; saidasAnt: number; advertencias: number; advHistTotal: number;
          insights: Array<{ texto: string; solucao: string; nivel: string }>;
          nivel: string;
        }>;
      }>;
    };
  };

  if (!body.telefones?.length || !body.relatorio) {
    return NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 });
  }

  const mesNome = new Date(body.mes + "-01T12:00:00Z")
    .toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

  const lines: string[] = [`📊 *Relatório de Ponto — ${mesNome}*\n`];

  for (const loja of body.relatorio.porLoja) {
    const { resumo, colaboradores } = loja;
    lines.push(`🏪 *${loja.restaurante}*`);
    const itens: string[] = [];
    if (resumo.totalHorasExtras > 0)  itens.push(`${resumo.totalHorasExtras}h extras`);
    if (resumo.totalFaltasInj > 0)    itens.push(`${resumo.totalFaltasInj} falta(s) inj.`);
    if (resumo.totalAtestados > 0)    itens.push(`${resumo.totalAtestados} atestado(s)`);
    if (resumo.totalAtrasos > 0)      itens.push(`${resumo.totalAtrasos} atraso(s)`);
    if (resumo.totalSaidasAnt > 0)    itens.push(`${resumo.totalSaidasAnt} saída antecip.`);
    if (resumo.totalAdvertencias > 0) itens.push(`${resumo.totalAdvertencias} adv.`);
    if (itens.length) lines.push(`   ${itens.join(" | ")}`);

    const criticos  = colaboradores.filter(c => c.nivel === "critico");
    const atencao   = colaboradores.filter(c => c.nivel === "atencao");

    if (criticos.length) {
      lines.push(`\n   🔴 *Crítico:*`);
      for (const c of criticos.slice(0, 5)) {
        const i = c.insights[0];
        lines.push(`   • *${c.nome}* — ${i.texto}`);
        lines.push(`     → ${i.solucao}`);
      }
    }
    if (atencao.length) {
      lines.push(`\n   🟡 *Atenção:*`);
      for (const c of atencao.slice(0, 3)) {
        const i = c.insights[0];
        lines.push(`   • *${c.nome}* — ${i.texto}`);
      }
    }
    lines.push("");
  }

  lines.push(`_Gerado pelo ERP Restaurantes — RH Ykedin_`);
  const text = lines.join("\n");

  const resultados: { tel: string; ok: boolean; error?: string }[] = [];
  for (const tel of body.telefones) {
    const r = await sendWhatsAppText(tel, text);
    resultados.push({ tel, ok: r.ok, error: r.error });
  }

  return NextResponse.json({
    ok: resultados.some(r => r.ok),
    enviados: resultados.filter(r => r.ok).length,
    erros: resultados.filter(r => !r.ok).map(r => `${r.tel}: ${r.error}`),
  });
}
