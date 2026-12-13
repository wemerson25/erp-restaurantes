import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { createPortalSessionToken, PORTAL_COOKIE_NAME } from "@/lib/portal-auth";

export async function POST(req: NextRequest) {
  await ensureFuncionarioColumns();
  const { cpf, senha } = await req.json();

  const cpfDigits = String(cpf ?? "").replace(/\D/g, "");
  if (!cpfDigits || !senha) {
    return NextResponse.json({ error: "Informe CPF e senha" }, { status: 400 });
  }

  const rows = await prisma.$queryRawUnsafe<{ id: string; nome: string; matricula: string; senhaPortal: string | null }[]>(
    `SELECT id, nome, matricula, senhaPortal FROM "Funcionario"
     WHERE REPLACE(REPLACE(REPLACE(cpf,'.',''),'-',''),' ','') = ? LIMIT 1`,
    cpfDigits,
  );
  const funcionario = rows[0];
  if (!funcionario || !funcionario.senhaPortal) {
    return NextResponse.json({ error: "CPF não encontrado ou primeiro acesso não realizado" }, { status: 404 });
  }

  const valid = await verifyPassword(String(senha), funcionario.senhaPortal);
  if (!valid) {
    return NextResponse.json({ error: "Senha incorreta" }, { status: 401 });
  }

  const token = await createPortalSessionToken({ id: funcionario.id, nome: funcionario.nome, matricula: funcionario.matricula });
  const response = NextResponse.json({ user: { id: funcionario.id, nome: funcionario.nome, matricula: funcionario.matricula } });
  response.cookies.set(PORTAL_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 60 * 60 * 24 * 7, path: "/" });
  return response;
}
