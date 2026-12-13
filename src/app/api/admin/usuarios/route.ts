import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (session?.role !== "ADMIN") return NextResponse.json({ error: "Não autorizado" }, { status: 403 });

  const [users, responsaveis] = await Promise.all([
    prisma.$queryRawUnsafe<{ id: string; name: string; email: string; role: string; pages: string | null }[]>(
      `SELECT id, name, email, role, pages FROM "User" ORDER BY name ASC`,
    ),
    prisma.$queryRawUnsafe<{ id: string; nome: string; login: string | null; cargo: string | null; permissao: string | null; ativo: number; pages: string | null }[]>(
      `SELECT id, nome, login, cargo, permissao, ativo, pages FROM "Responsavel" ORDER BY nome ASC`,
    ),
  ]);

  return NextResponse.json({
    users: users.map((u) => ({ ...u, source: "user" })),
    responsaveis: responsaveis.map((r) => ({ ...r, source: "responsavel" })),
  });
}
