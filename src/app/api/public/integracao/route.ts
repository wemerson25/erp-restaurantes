import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

type DependenteIn = { nome?: string; dataNascimento?: string; cpf?: string; invalido?: boolean };

export async function POST(req: NextRequest) {
  await ensureComprasTables();
  const { dataNascimento, celular, email, pis, temDependente, cpfDependente, dependentes } = await req.json();

  if (!dataNascimento || !celular || !email || !pis) {
    return NextResponse.json({ error: "Preencha todos os campos obrigatórios." }, { status: 400 });
  }

  // Lista de dependentes (nome, nascimento, CPF, invalidez) — vira o cadastro de Dependente na ativação
  const deps = (Array.isArray(dependentes) ? (dependentes as DependenteIn[]) : [])
    .filter((d) => d?.nome && d?.dataNascimento && /^\d{4}-\d{2}-\d{2}$/.test(d.dataNascimento))
    .slice(0, 10)
    .map((d) => ({
      nome: String(d.nome).trim().slice(0, 120),
      dataNascimento: d.dataNascimento,
      cpf: String(d.cpf ?? "").replace(/\D/g, "").slice(0, 11) || null,
      invalido: !!d.invalido,
    }));
  if (temDependente && deps.length === 0 && !cpfDependente) {
    return NextResponse.json({ error: "Informe os dados do dependente." }, { status: 400 });
  }

  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Integracao" (id, dataNascimento, celular, email, pis, temDependente, cpfDependente, dependentes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id, dataNascimento, celular, email, pis,
    temDependente ? 1 : 0,
    deps[0]?.cpf ?? cpfDependente ?? null,
    deps.length ? JSON.stringify(deps) : null,
  );

  return NextResponse.json({ id }, { status: 201 });
}
