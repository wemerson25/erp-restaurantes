import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { calcularRescisaoFuncionario as calcular, type RescisaoParams as Params } from "@/lib/rescisao-funcionario";
import { registrarAuditoria } from "@/lib/audit";

export const maxDuration = 60;

/** GET sem funcionarioId: lista quem precisa de rescisão (aviso prévio ou desligado nos últimos 180 dias). */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const sp = req.nextUrl.searchParams;
  const funcionarioId = sp.get("funcionarioId");

  if (!funcionarioId) {
    const desde = new Date(Date.now() - 180 * 86400000);
    const lista = await prisma.funcionario.findMany({
      where: { OR: [{ status: "AVISO_PREVIO" }, { status: "DEMITIDO", dataDemissao: { gte: desde } }] },
      select: {
        id: true, nome: true, status: true, dataDemissao: true, tipoDemissao: true,
        restaurante: { select: { nome: true } },
        folhas: { where: { tipo: "RESCISAO" }, select: { id: true, status: true } },
      },
      orderBy: { dataDemissao: "desc" },
    });
    return NextResponse.json(lista.map((x) => ({
      id: x.id, nome: x.nome, status: x.status, dataDemissao: x.dataDemissao, tipoDemissao: x.tipoDemissao,
      restaurante: x.restaurante.nome, rescisao: x.folhas[0] ?? null,
    })));
  }

  try {
    const saldo = sp.get("saldoFgts");
    return NextResponse.json(await calcular({
      funcionarioId,
      avisoIndenizado: sp.has("avisoIndenizado") ? sp.get("avisoIndenizado") === "1" : undefined,
      afastamento: sp.get("afastamento") || undefined,
      saldoFgts: saldo ? Number(saldo) : null,
    }));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}

/** POST: grava a rescisão como FolhaPagamento tipo RESCISAO (substitui uma pendente anterior). */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  try {
    const body = await req.json() as Params;
    const c = await calcular(body);
    const r = c.resultado;
    const anterior = await prisma.folhaPagamento.findFirst({ where: { funcionarioId: body.funcionarioId, tipo: "RESCISAO" } });
    if (anterior && anterior.status !== "PENDENTE")
      return NextResponse.json({ error: "Já existe rescisão aprovada/paga para este colaborador" }, { status: 400 });
    if (anterior) await prisma.folhaPagamento.delete({ where: { id: anterior.id } });

    const inss = r.rubricas.filter((x) => x.descricao.startsWith("INSS")).reduce((s, x) => s + (x.desconto ?? 0), 0);
    const irrf = r.rubricas.filter((x) => x.descricao.startsWith("IRRF")).reduce((s, x) => s + (x.desconto ?? 0), 0);
    const folha = await prisma.folhaPagamento.create({
      data: {
        funcionarioId: body.funcionarioId, competencia: c.competencia, tipo: "RESCISAO",
        salarioBruto: r.totalProventos, descontoINSS: inss, descontoIRRF: irrf,
        outrosDescontos: Math.round((r.totalDescontos - inss - irrf) * 100) / 100,
        valorFGTS: r.fgtsRescisao, salarioLiquido: r.liquido,
        detalhes: JSON.stringify(r.rubricas),
        observacoes: [
          `Rescisão ${c.funcionario.tipoDemissao} · afastamento ${c.parametros.afastamento} · aviso ${c.parametros.avisoIndenizado ? "indenizado" : "trabalhado"} (${c.parametros.diasAviso} dias)`,
          `Multa FGTS R$ ${r.multaFgts.toFixed(2)}${r.saldoFgtsEstimado ? " (estimada)" : ""}`,
        ].join(" · "),
        status: "PENDENTE",
      },
    });
    await registrarAuditoria({ usuario: session.name, funcionarioId: body.funcionarioId, entidade: "Folha", entidadeId: folha.id, acao: "CRIAR", resumo: `Rescisão calculada — líquido R$ ${r.liquido.toFixed(2)}` });
    return NextResponse.json({ ok: true, id: folha.id }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
