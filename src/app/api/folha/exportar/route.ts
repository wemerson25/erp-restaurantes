import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { calcularFolhaCompetencia } from "@/lib/folha-competencia";

export const maxDuration = 60;

const r2 = (n: number) => Math.round(n * 100) / 100;
const dia = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10).split("-").reverse().join("/") : "");

interface Rubrica { descricao: string; referencia?: string; provento?: number; desconto?: number; info?: number }

/**
 * Pacote do mês para a contabilidade (Excel):
 *  1. Folha        — valores gravados das folhas do mês (mensal, 13º, rescisão)
 *  2. Rubricas     — uma linha por rubrica de cada folha (formato holerite)
 *  3. Eventos      — horas do ponto por colaborador: normais, HE 50/100, noturnas, faltas, banco de horas
 *  4. Movimentações — admissões, desligamentos, férias e afastamentos do mês
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const competencia = req.nextUrl.searchParams.get("competencia") ?? "";
  if (!/^\d{4}-\d{2}$/.test(competencia)) return NextResponse.json({ error: "Competência inválida" }, { status: 400 });
  const [y, m] = competencia.split("-").map(Number);
  const inicio = new Date(Date.UTC(y, m - 1, 1));
  const fim = new Date(Date.UTC(y, m, 1));

  const [folhas, calc, admissoes, desligados, ferias, ausencias] = await Promise.all([
    prisma.folhaPagamento.findMany({
      where: { competencia },
      include: { funcionario: { select: { nome: true, matricula: true, cpf: true, pisPassep: true, cargo: { select: { nome: true } }, restaurante: { select: { nome: true } }, restauranteContratacao: { select: { nome: true } } } } },
      orderBy: [{ tipo: "asc" }],
    }),
    calcularFolhaCompetencia(competencia, { status: ["ATIVO", "FERIAS", "AVISO_PREVIO"], incluirDesligadosNoMes: true }),
    prisma.funcionario.findMany({ where: { dataAdmissao: { gte: inicio, lt: fim } }, select: { nome: true, cpf: true, dataAdmissao: true, salario: true, tipoContrato: true, cargo: { select: { nome: true } }, restaurante: { select: { nome: true } } } }),
    prisma.funcionario.findMany({ where: { dataDemissao: { gte: inicio, lt: fim } }, select: { nome: true, cpf: true, dataDemissao: true, tipoDemissao: true, status: true, restaurante: { select: { nome: true } } } }),
    prisma.ferias.findMany({ where: { status: { not: "CANCELADA" }, dataInicio: { lt: fim }, dataFim: { gte: inicio } }, include: { funcionario: { select: { nome: true, cpf: true } } } }),
    prisma.ausencia.findMany({ where: { status: { not: "REPROVADO" }, dataInicio: { lt: fim }, dataFim: { gte: inicio } }, include: { funcionario: { select: { nome: true, cpf: true } } } }),
  ]);

  const TIPO: Record<string, string> = { MENSAL: "Mensal", DECIMO_1: "13º 1ª parcela", DECIMO_2: "13º 2ª parcela", RESCISAO: "Rescisão" };

  const abaFolha = folhas.map((f) => ({
    Tipo: TIPO[f.tipo] ?? f.tipo,
    Matrícula: f.funcionario.matricula,
    Nome: f.funcionario.nome,
    CPF: f.funcionario.cpf,
    PIS: f.funcionario.pisPassep ?? "",
    Cargo: f.funcionario.cargo.nome,
    "Local de trabalho": f.funcionario.restaurante.nome,
    Empregador: (f.funcionario.restauranteContratacao ?? f.funcionario.restaurante).nome,
    "Proventos (bruto)": r2(f.salarioBruto),
    "Horas extras (R$)": r2(f.valorHorasExtras),
    "Faltas / outros descontos": r2(f.outrosDescontos),
    INSS: r2(f.descontoINSS),
    IRRF: r2(f.descontoIRRF),
    "Indenizatórios": r2(f.outrosBeneficios),
    "Salário-família": r2(f.salarioFamilia),
    Líquido: r2(f.salarioLiquido),
    FGTS: r2(f.valorFGTS),
    Status: f.status,
    Observações: f.observacoes ?? "",
  }));

  const abaRubricas: Record<string, unknown>[] = [];
  for (const f of folhas) {
    let rub: Rubrica[] = [];
    try { rub = f.detalhes ? JSON.parse(f.detalhes) : []; } catch { /* folha antiga */ }
    for (const r of rub) {
      abaRubricas.push({
        Tipo: TIPO[f.tipo] ?? f.tipo, Nome: f.funcionario.nome, CPF: f.funcionario.cpf,
        Rubrica: r.descricao, Referência: r.referencia ?? "",
        Provento: r.provento ? r2(r.provento) : "", Desconto: r.desconto ? r2(r.desconto) : "", "Base/informativo": r.info ? r2(r.info) : "",
      });
    }
  }

  const abaEventos = calc.itens.map((it) => {
    const r = it.resultado;
    return {
      Nome: it.nome,
      "Local de trabalho": it.restaurante,
      Empregador: it.empregador,
      Contrato: it.tipoContrato,
      "Tem ponto no mês": it.temPonto ? "Sim" : "Não",
      "Horas normais (horista)": r.horista ? r2(r.horasConsideradas) : "",
      "HE 50% (h)": r2(r.horasExtras50),
      "HE 100% (h)": r2(r.horasExtras100),
      "Horas noturnas (h relógio)": r2(r.horasNoturnas),
      "Banco de horas — creditado (h)": it.horasBanco || "",
      "Faltas injustificadas (dias)": it.diasFalta.length || "",
      "Datas das faltas": it.diasFalta.map(dia).join(", "),
      "Semanas com DSR perdido": r.semanasDsrPerdido || "",
      "Atrasos no ponto — não descontados (h)": it.horasAtrasoPonto || "",
      "Dias de férias no mês": it.diasFeriasNoMes || "",
    };
  });

  const TIPO_DEM: Record<string, string> = { SEM_JUSTA_CAUSA: "Sem justa causa", JUSTA_CAUSA: "Justa causa", ACORDO: "Acordo (484-A)", PEDIU_DEMISSAO: "Pedido de demissão" };
  const abaMov: Record<string, unknown>[] = [
    ...admissoes.map((f) => ({ Movimento: "Admissão", Nome: f.nome, CPF: f.cpf, Local: f.restaurante.nome, Início: dia(f.dataAdmissao), Fim: "", Detalhe: `${f.cargo.nome} · ${f.tipoContrato} · R$ ${f.salario.toFixed(2)}` })),
    ...desligados.map((f) => ({ Movimento: f.status === "AVISO_PREVIO" ? "Aviso prévio" : "Desligamento", Nome: f.nome, CPF: f.cpf, Local: f.restaurante.nome, Início: dia(f.dataDemissao), Fim: "", Detalhe: TIPO_DEM[f.tipoDemissao ?? ""] ?? f.tipoDemissao ?? "" })),
    ...ferias.map((f) => ({ Movimento: "Férias", Nome: f.funcionario.nome, CPF: f.funcionario.cpf, Local: "", Início: dia(f.dataInicio), Fim: dia(f.dataFim), Detalhe: `${f.diasCorridos} dias${f.diasVendidos ? ` + ${f.diasVendidos} vendidos` : ""} · ${f.status}` })),
    ...ausencias.map((a) => ({ Movimento: "Afastamento", Nome: a.funcionario.nome, CPF: a.funcionario.cpf, Local: "", Início: dia(a.dataInicio), Fim: dia(a.dataFim), Detalhe: `${a.tipo} · ${a.diasAfastamento} dia(s) · ${a.status}` })),
  ];

  const wb = XLSX.utils.book_new();
  const add = (nome: string, linhas: Record<string, unknown>[], vazio: string) => {
    const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ Aviso: vazio }]);
    const cols = Object.keys(linhas[0] ?? { Aviso: "" });
    ws["!cols"] = cols.map((c) => ({ wch: Math.min(45, Math.max(c.length + 2, 12)) }));
    XLSX.utils.book_append_sheet(wb, ws, nome);
  };
  add("Folha", abaFolha, "Nenhuma folha gerada para o mês");
  add("Rubricas", abaRubricas, "Sem detalhamento por rubrica");
  add("Eventos do ponto", abaEventos, "Sem colaboradores no mês");
  add("Movimentações", abaMov, "Sem movimentações no mês");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="contabilidade-${competencia}.xlsx"`,
    },
  });
}
