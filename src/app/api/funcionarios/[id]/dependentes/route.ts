import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import {
  elegivelSalarioFamilia, calcularSalarioFamilia, SALARIO_FAMILIA_COTA, SALARIO_FAMILIA_LIMITE, PARENTESCO_OPTIONS,
} from "@/lib/folha-calculo";

const PARENTESCOS = new Set(PARENTESCO_OPTIONS.map((p) => p.value));

function competenciaAtual() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// GET: dependentes + situação do salário-família no mês atual
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id } = await params;

  const [funcionario, dependentes] = await Promise.all([
    prisma.funcionario.findUnique({
      where: { id },
      select: { salario: true, tipoContrato: true, status: true, componentesSalariais: { where: { ativo: true, natureza: "SALARIAL" }, select: { valor: true } } },
    }),
    prisma.dependente.findMany({ where: { funcionarioId: id }, orderBy: { dataNascimento: "asc" } }),
  ]);
  if (!funcionario) return NextResponse.json({ error: "Funcionário não encontrado" }, { status: 404 });

  const competencia = competenciaAtual();
  const elegiveis = dependentes.filter((d) => elegivelSalarioFamilia(d, competencia));
  // horista: remuneração depende das horas do mês — a folha confere o limite com o valor real
  const remuneracao = funcionario.tipoContrato === "HORISTA"
    ? null
    : funcionario.salario + funcionario.componentesSalariais.reduce((s, c) => s + c.valor, 0);

  return NextResponse.json({
    dependentes: dependentes.map((d) => ({ ...d, elegivelSalarioFamilia: elegivelSalarioFamilia(d, competencia) })),
    salarioFamilia: {
      competencia,
      cota: SALARIO_FAMILIA_COTA,
      limite: SALARIO_FAMILIA_LIMITE,
      elegiveis: elegiveis.length,
      remuneracao,
      dentroDoLimite: remuneracao == null ? null : remuneracao <= SALARIO_FAMILIA_LIMITE,
      valorMensal: remuneracao == null ? null : calcularSalarioFamilia(remuneracao, elegiveis.length),
      ativo: funcionario.status !== "DEMITIDO",
    },
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  const { id } = await params;
  const body = await req.json();

  if (!body.nome?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(body.dataNascimento ?? "")) {
    return NextResponse.json({ error: "Informe nome e data de nascimento do dependente" }, { status: 400 });
  }
  const dep = await prisma.dependente.create({
    data: {
      funcionarioId: id,
      nome: String(body.nome).trim(),
      cpf: String(body.cpf ?? "").replace(/\D/g, "") || null,
      dataNascimento: new Date(body.dataNascimento),
      parentesco: PARENTESCOS.has(body.parentesco) ? body.parentesco : "FILHO",
      invalido: !!body.invalido,
      deduzIrrf: body.deduzIrrf !== false,
    },
  });
  return NextResponse.json(dep, { status: 201 });
}
