import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { createPortalSessionToken, PORTAL_COOKIE_NAME } from "@/lib/portal-auth";

export async function POST(req: NextRequest) {
  await ensureFuncionarioColumns();
  const { cpf, dataNascimento, novaSenha } = await req.json();

  const cpfDigits = String(cpf ?? "").replace(/\D/g, "");
  if (!cpfDigits || !dataNascimento || !novaSenha) {
    return NextResponse.json({ error: "Preencha todos os campos" }, { status: 400 });
  }
  if (String(novaSenha).length < 6) {
    return NextResponse.json({ error: "A senha deve ter pelo menos 6 caracteres" }, { status: 400 });
  }

  const rows = await prisma.$queryRawUnsafe<{ id: string; nome: string; matricula: string; dataNascimento: string; senhaPortal: string | null }[]>(
    `SELECT id, nome, matricula, dataNascimento, senhaPortal FROM "Funcionario"
     WHERE REPLACE(REPLACE(REPLACE(cpf,'.',''),'-',''),' ','') = ? LIMIT 1`,
    cpfDigits,
  );
  const funcionario = rows[0];
  if (!funcionario) {
    return NextResponse.json({ error: "CPF não encontrado" }, { status: 404 });
  }

  const nascStr = new Date(funcionario.dataNascimento).toISOString().slice(0, 10);
  if (nascStr !== dataNascimento) {
    return NextResponse.json({ error: "Data de nascimento não confere" }, { status: 401 });
  }

  if (funcionario.senhaPortal) {
    return NextResponse.json({ error: "Este CPF já tem senha cadastrada. Use a tela de login." }, { status: 409 });
  }

  const hashed = await hashPassword(String(novaSenha));
  await prisma.$executeRawUnsafe(`UPDATE "Funcionario" SET senhaPortal=? WHERE id=?`, hashed, funcionario.id);

  const token = await createPortalSessionToken({ id: funcionario.id, nome: funcionario.nome, matricula: funcionario.matricula });
  const response = NextResponse.json({ user: { id: funcionario.id, nome: funcionario.nome, matricula: funcionario.matricula } });
  response.cookies.set(PORTAL_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 60 * 60 * 24 * 7, path: "/" });
  return response;
}
