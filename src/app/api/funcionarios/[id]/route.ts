import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { dispararEvento } from "@/lib/notificacao-config";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { ensureFeriasColumns } from "@/lib/ferias-setup";
import { formatCurrency } from "@/lib/utils";
import { desligarFuncionario } from "@/lib/desvincular-funcionario";
import { calcularAvisoPrevio } from "@/lib/aviso-previo";
import { registrarAuditoria, diffCampos } from "@/lib/audit";

const CAMPOS_AUDITADOS: Record<string, string> = {
  nome: "Nome", cpf: "CPF", salario: "Salário", tipoContrato: "Tipo de contrato", cargoId: "Cargo",
  status: "Status", dataAdmissao: "Admissão", dataDemissao: "Demissão",
  tipoDemissao: "Tipo de demissão", turno: "Turno",
  telefone: "Telefone", endereco: "Endereço", email: "E-mail", pisPassep: "PIS", ctps: "CTPS",
};

// Campos que nunca podem ser alterados por esta rota (senha do portal, chaves e dados de sistema).
const CAMPOS_BLOQUEADOS = new Set(["id", "senhaPortal", "desligamentoSnapshot", "createdAt", "updatedAt"]);
const CAMPOS_PERMITIDOS = new Set<string>(
  Object.values(Prisma.FuncionarioScalarFieldEnum).filter((c) => !CAMPOS_BLOQUEADOS.has(c)),
);

const TIPO_CONTRATO_LABEL: Record<string, string> = {
  CLT: "CLT", PJ: "PJ", TEMPORARIO: "Temporário", ESTAGIO: "Estágio", HORISTA: "Horista",
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  await ensureFeriasColumns();

  const { id } = await params;
  const funcionario = await prisma.funcionario.findUnique({
    where: { id },
    omit: { senhaPortal: true },
    include: {
      restaurante: true,
      restauranteContratacao: true,
      cargo: true,
      registrosPonto: { orderBy: { data: "desc" }, take: 30 },
      ferias: { orderBy: { dataInicio: "desc" } },
      folhas: { orderBy: { competencia: "desc" }, take: 12 },
      advertencias: { orderBy: { data: "desc" } },
      transferencias: { orderBy: { data: "desc" } },
    },
  });

  if (!funcionario) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  return NextResponse.json(funcionario);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  const body = await req.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }
  // Aceita só colunas reais do funcionário; o resto é ignorado.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mesmo formato livre que a rota já recebia
  const data: Record<string, any> = Object.fromEntries(
    Object.entries(body).filter(([k]) => CAMPOS_PERMITIDOS.has(k)),
  );

  const antes = await prisma.funcionario.findUnique({
    where: { id },
    omit: { senhaPortal: true },
    include: { cargo: { select: { nome: true } } },
  });
  if (!antes) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  const funcionario = await prisma.funcionario.update({
    where: { id },
    data: {
      ...data,
      dataNascimento: data.dataNascimento ? new Date(data.dataNascimento) : undefined,
      dataAdmissao: data.dataAdmissao ? new Date(data.dataAdmissao) : undefined,
      dataDemissao: data.dataDemissao ? new Date(data.dataDemissao) : undefined,
      salario: data.salario ? parseFloat(data.salario) : undefined,
      horarioTrabalhoId: data.horarioTrabalhoId !== undefined ? (data.horarioTrabalhoId || null) : undefined,
    },
    omit: { senhaPortal: true },
    include: {
      restaurante: { select: { nome: true } },
      cargo: { select: { nome: true } },
    },
  });

  const mudancas = diffCampos(
    { ...antes, cargoId: antes.cargo.nome } as Record<string, unknown>,
    { ...funcionario, cargoId: funcionario.cargo.nome } as Record<string, unknown>,
    Object.fromEntries(Object.entries(CAMPOS_AUDITADOS).filter(([k]) => k in data)),
  );
  if (mudancas.length) {
    await registrarAuditoria({
      usuario: session.name, funcionarioId: id, entidade: "Funcionario", entidadeId: id, acao: "ALTERAR",
      resumo: mudancas.map((m) => `${m.campo}: ${m.de} → ${m.para}`).join(" · "), detalhes: mudancas,
    });
  }

  if (data.status !== "DEMITIDO" && data.status !== "AVISO_PREVIO") {
    const novoSalario = data.salario !== undefined ? parseFloat(data.salario) : undefined;
    const mudouCargo = data.cargoId !== undefined && data.cargoId !== antes.cargoId;
    const mudouTipoContrato = data.tipoContrato !== undefined && data.tipoContrato !== antes.tipoContrato;
    const mudouSalario = novoSalario !== undefined && !isNaN(novoSalario) && novoSalario !== antes.salario;

    if (mudouCargo || mudouTipoContrato || mudouSalario) {
      const linhas = [
        `📝 *Mudança Contratual*\n`,
        `Colaborador: *${funcionario.nome}*`,
        `Restaurante: ${funcionario.restaurante.nome}`,
      ];
      if (mudouCargo) linhas.push(`Cargo: ${antes.cargo.nome} → *${funcionario.cargo.nome}*`);
      if (mudouTipoContrato) {
        linhas.push(`Tipo de Contrato: ${TIPO_CONTRATO_LABEL[antes.tipoContrato] ?? antes.tipoContrato} → *${TIPO_CONTRATO_LABEL[data.tipoContrato] ?? data.tipoContrato}*`);
      }
      if (mudouSalario) linhas.push(`Salário: ${formatCurrency(antes.salario)} → *${formatCurrency(funcionario.salario)}*`);
      linhas.push(`\n_RH — Grupo Ykedin_`);
      await dispararEvento("MUDANCA_CONTRATO", linhas.join("\n"));
    }
  }

  if (data.status === "DEMITIDO" || data.status === "AVISO_PREVIO") {
    const tipoLabel: Record<string, string> = {
      SEM_JUSTA_CAUSA: "Sem Justa Causa", JUSTA_CAUSA: "Justa Causa",
      ACORDO: "Acordo", PEDIU_DEMISSAO: "Pediu Demissão",
    };
    const demData = data.dataDemissao
      ? new Date(data.dataDemissao).toLocaleDateString("pt-BR", { timeZone: "UTC" })
      : new Date().toLocaleDateString("pt-BR");

    let demMsg: string;
    if (data.status === "AVISO_PREVIO") {
      const ap = calcularAvisoPrevio(funcionario.dataAdmissao, data.dataDemissao ?? new Date(), data.tipoDemissao ?? "");
      const dataFimStr = ap.dataFim ? ap.dataFim.toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—";
      demMsg = [
        `📋 *Aviso Prévio Iniciado*\n`,
        `Colaborador: *${funcionario.nome}*`,
        `Cargo: ${funcionario.cargo.nome}`,
        `Restaurante: ${funcionario.restaurante.nome}`,
        `Comunicado em: *${demData}*`,
        data.tipoDemissao ? `Tipo: *${tipoLabel[data.tipoDemissao] ?? data.tipoDemissao}*` : "",
        `Aviso: *${ap.dias} dias* — último dia de trabalho: *${dataFimStr}*`,
        `\n_RH — Grupo Ykedin_`,
      ].filter(Boolean).join("\n");
    } else {
      demMsg = [
        `📋 *Demissão Registrada*\n`,
        `Colaborador: *${funcionario.nome}*`,
        `Cargo: ${funcionario.cargo.nome}`,
        `Restaurante: ${funcionario.restaurante.nome}`,
        `Data: *${demData}*`,
        data.tipoDemissao ? `Tipo: *${tipoLabel[data.tipoDemissao] ?? data.tipoDemissao}*` : "",
        `\n_RH — Grupo Ykedin_`,
      ].filter(Boolean).join("\n");
    }
    await dispararEvento("DEMISSAO", demMsg);
  }

  if (data.status === "DEMITIDO") {
    await desligarFuncionario(id);
  }

  return NextResponse.json(funcionario);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();

  const { id } = await params;
  await prisma.funcionario.update({
    where: { id },
    data: { status: "DEMITIDO", dataDemissao: new Date() },
  });
  await desligarFuncionario(id);
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "Funcionario", entidadeId: id, acao: "STATUS", resumo: "Desligado (exclusão pela lista)" });

  return NextResponse.json({ ok: true });
}
