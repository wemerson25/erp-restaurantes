import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { calcularFolhaCompetencia } from "@/lib/folha-competencia";

// Folha aproximada por loja numa competência (padrão: mês atual), considerando dias do mês,
// feriados (DSR/horas do horista), admissões/desligamentos no mês, horas extras do ponto
// (ou do mês anterior, enquanto o mês não tem ponto), rubricas, salário-família, FGTS e
// provisões de 13º e férias.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const hoje = new Date();
  const atual = `${hoje.getUTCFullYear()}-${String(hoje.getUTCMonth() + 1).padStart(2, "0")}`;
  const competencia = req.nextUrl.searchParams.get("competencia") ?? atual;
  if (!/^\d{4}-\d{2}$/.test(competencia)) {
    return NextResponse.json({ error: "Competência inválida (use AAAA-MM)" }, { status: 400 });
  }

  try {
    const { cal, itens } = await calcularFolhaCompetencia(competencia, {
      status: ["ATIVO", "AVISO_PREVIO", "FERIAS", "AFASTADO"],
      estimarSemPonto: true,
      incluirDesligadosNoMes: true,
    });

    const lojas = new Map<string, {
      restaurante: string; colaboradores: number; horistas: number; estimados: number;
      /** contratados por esta loja que trabalham em outra unidade */
      emOutraUnidade: { nome: string; unidade: string }[];
      salarios: number; horasExtras: number; dsr: number; bruto: number; indenizatorios: number;
      salarioFamilia: number; fgts: number; provisoes: number; custoTotal: number; liquido: number;
    }>();

    for (const it of itens) {
      const r = it.resultado;
      if (r.salarioBruto <= 0 && it.totalIndenizatorio <= 0) continue;
      // Folha é da empresa que contratou (paga), não da unidade onde a pessoa trabalha
      const l = lojas.get(it.empregador) ?? {
        restaurante: it.empregador, colaboradores: 0, horistas: 0, estimados: 0, emOutraUnidade: [],
        salarios: 0, horasExtras: 0, dsr: 0, bruto: 0, indenizatorios: 0,
        salarioFamilia: 0, fgts: 0, provisoes: 0, custoTotal: 0, liquido: 0,
      };
      l.colaboradores++;
      if (r.horista) l.horistas++;
      if (it.estimado) l.estimados++;
      if (it.empregadorId !== it.restauranteId) l.emOutraUnidade.push({ nome: it.nome, unidade: it.restaurante });
      l.salarios += r.salarioBase;
      l.dsr += r.dsr;
      l.horasExtras += r.valorHorasExtras;
      l.bruto += r.salarioBruto;
      l.indenizatorios += it.totalIndenizatorio;
      l.salarioFamilia += r.salarioFamilia;
      l.fgts += r.valorFGTS;
      l.custoTotal += r.custoEmpresa;
      l.provisoes += r.custoEmpresa - r.salarioBruto - it.totalIndenizatorio - r.valorFGTS;
      l.liquido += r.salarioLiquido;
      lojas.set(it.empregador, l);
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    const porLoja = [...lojas.values()]
      .map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, typeof v === "number" ? round(v) : v])) as unknown as typeof l)
      .sort((a, b) => b.custoTotal - a.custoTotal);

    const soma = (k: keyof (typeof porLoja)[number]) => round(porLoja.reduce((s, l) => s + (l[k] as number), 0));

    return NextResponse.json({
      competencia,
      calendario: { diasNoMes: cal.diasNoMes, domingos: cal.domingos, feriados: cal.feriados, diasUteis: cal.diasUteis },
      porLoja,
      total: {
        colaboradores: soma("colaboradores"), bruto: soma("bruto"), fgts: soma("fgts"),
        salarioFamilia: soma("salarioFamilia"), indenizatorios: soma("indenizatorios"),
        provisoes: soma("provisoes"), custoTotal: soma("custoTotal"), liquido: soma("liquido"),
      },
    });
  } catch (e) {
    return NextResponse.json({ error: "Erro", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
