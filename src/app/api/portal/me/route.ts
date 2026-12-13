import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPortalSession } from "@/lib/portal-auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { ensureFeriasColumns } from "@/lib/ferias-setup";

export async function GET() {
  const session = await getPortalSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureFuncionarioColumns();
  await ensureFeriasColumns();

  const funcionario = await prisma.funcionario.findUnique({
    where: { id: session.id },
    select: {
      id: true, nome: true, matricula: true, email: true, telefone: true,
      endereco: true, cidade: true, estado: true, cep: true,
      dataAdmissao: true, salario: true, tipoContrato: true, turno: true, status: true,
      cargo: { select: { nome: true, departamento: true } },
      restaurante: { select: { nome: true, cidade: true } },
      ferias: {
        orderBy: { dataInicio: "desc" },
        select: { id: true, dataInicio: true, dataFim: true, diasCorridos: true, diasVendidos: true, status: true },
      },
    },
  });

  if (!funcionario) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  return NextResponse.json(funcionario);
}
