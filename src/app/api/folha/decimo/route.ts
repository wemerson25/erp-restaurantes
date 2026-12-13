import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { calcularRemuneracaoMedia } from "@/lib/remuneracao-media";
import { avos13, calcularDecimo13 } from "@/lib/verbas-rescisorias";

export const maxDuration = 60;

/**
 * Gera o 13º salário do ano.
 *  parcela 1 → competência AAAA-11, tipo DECIMO_1 (até 30/11): metade, avos até novembro, média até outubro.
 *  parcela 2 → competência AAAA-12, tipo DECIMO_2 (até 20/12): integral, avos até dezembro, média até novembro,
 *              com INSS/IRRF, abatendo a 1ª parcela gerada.
 * Quem está em aviso prévio recebe o 13º proporcional na rescisão — fica de fora.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { ano, parcela, restauranteId } = await req.json() as { ano: number; parcela: 1 | 2; restauranteId?: string };
  if (!Number.isInteger(ano) || ano < 2020 || (parcela !== 1 && parcela !== 2))
    return NextResponse.json({ error: "Informe ano e parcela (1 ou 2)" }, { status: 400 });

  const tipo = parcela === 1 ? "DECIMO_1" : "DECIMO_2";
  const competencia = `${ano}-${parcela === 1 ? "11" : "12"}`;
  const ate = new Date(Date.UTC(ano, parcela === 1 ? 10 : 11, parcela === 1 ? 30 : 31));

  const funcs = await prisma.funcionario.findMany({
    where: {
      status: { in: ["ATIVO", "FERIAS"] },
      dataAdmissao: { lte: ate },
      ...(restauranteId ? { restauranteId } : {}),
    },
    select: {
      id: true, nome: true, dataAdmissao: true,
      dependentes: { select: { deduzIrrf: true } },
    },
  });
  const emAviso = await prisma.funcionario.findMany({
    where: { status: "AVISO_PREVIO", ...(restauranteId ? { restauranteId } : {}) },
    select: { nome: true },
  });

  const medias = await calcularRemuneracaoMedia(ano, parcela === 1 ? 10 : 11, funcs.map((f) => f.id));
  const primeiras = parcela === 2
    ? await prisma.folhaPagamento.findMany({ where: { competencia: `${ano}-11`, tipo: "DECIMO_1", funcionarioId: { in: funcs.map((f) => f.id) } } })
    : [];

  let geradas = 0, jaExistiam = 0;
  const semAvos: string[] = [];
  for (const f of funcs) {
    const existe = await prisma.folhaPagamento.findFirst({ where: { funcionarioId: f.id, competencia, tipo } });
    if (existe) { jaExistiam++; continue; }
    const avos = avos13(f.dataAdmissao, ano, ate);
    if (avos === 0) { semAvos.push(f.nome); continue; }
    const media = medias.get(f.id)!;
    const adiantamento = primeiras.find((p) => p.funcionarioId === f.id)?.salarioBruto ?? 0;
    const r = calcularDecimo13({
      base: media.base, avos, parcela, adiantamento,
      dependentesIrrf: f.dependentes.filter((d) => d.deduzIrrf).length,
      referenciaBase: `base R$ ${media.base.toFixed(2)} (${media.referencia})`,
    });
    const obs = [`${avos}/12 avos · base R$ ${media.base.toFixed(2)} — ${media.referencia}`];
    if (parcela === 2 && adiantamento === 0) obs.push("⚠ 1ª parcela não encontrada no sistema — nada foi abatido");
    await prisma.folhaPagamento.create({
      data: {
        funcionarioId: f.id, competencia, tipo,
        salarioBruto: r.bruto, descontoINSS: r.inss, descontoIRRF: r.irrf, valorFGTS: r.fgts,
        outrosDescontos: r.adiantamento, salarioLiquido: r.liquido,
        detalhes: JSON.stringify(r.rubricas), observacoes: obs.join(" · "), status: "PENDENTE",
      },
    });
    geradas++;
  }

  return NextResponse.json({ geradas, jaExistiam, semAvos, emAviso: emAviso.map((f) => f.nome) }, { status: 201 });
}
