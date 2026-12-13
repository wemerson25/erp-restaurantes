import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSessionToken } from "@/lib/auth";
import { ensureComprasTables } from "@/lib/compras-setup";

function parsePages(raw: string | null | undefined): string[] | undefined {
  if (!raw) return undefined;
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.length > 0 ? arr : undefined;
  } catch { return undefined; }
}

async function findUserByEmail(email: string) {
  return prisma.$queryRawUnsafe<{ id: string; name: string; email: string; role: string; password: string; pages: string | null }[]>(
    `SELECT id, name, email, role, password, pages FROM "User" WHERE email=? LIMIT 1`, email,
  ).catch(() => []);
}

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ error: "Email e senha obrigatórios" }, { status: 400 });
  }

  // Fast path: check User table first, without running the (slow) full schema setup.
  // Only fall back to ensureComprasTables() below when this misses — that's the
  // one case that genuinely needs the Responsavel table / column migrations.
  let userRows = await findUserByEmail(email);
  if (userRows.length === 0) {
    await ensureComprasTables();
    userRows = await findUserByEmail(email);
  }
  const user = userRows[0];
  if (user) {
    if (user.role === "BLOQUEADO") {
      return NextResponse.json({ error: "Acesso bloqueado. Contate o administrador." }, { status: 403 });
    }
    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: "Credenciais inválidas" }, { status: 401 });
    }
    const pages = parsePages(user.pages);
    const token = await createSessionToken({ id: user.id, name: user.name, email: user.email, role: user.role, pages });
    const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, pages } });
    const maxAge = 60 * 60 * 24 * 7;
    response.cookies.set("session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge, path: "/" });
    response.cookies.set("user-meta", JSON.stringify({ pages: pages ?? null }), { httpOnly: false, maxAge, path: "/" });
    return response;
  }

  // Check Responsavel table (login + plain-text senha)
  const respRows = await prisma.$queryRawUnsafe<{ id: string; nome: string; login: string | null; senha: string | null; permissao: string | null; pages: string | null }[]>(
    `SELECT id, nome, login, senha, permissao, pages FROM "Responsavel" WHERE login=? AND ativo=1 LIMIT 1`,
    email,
  );
  const resp = respRows[0];
  if (resp && resp.permissao === "BLOQUEADO") {
    return NextResponse.json({ error: "Acesso bloqueado. Contate o administrador." }, { status: 403 });
  }
  if (resp && resp.senha === password) {
    const role = resp.permissao ?? "COMPRAS";
    const pages = parsePages(resp.pages);
    const token = await createSessionToken({ id: resp.id, name: resp.nome, email: "", role, pages });
    const response = NextResponse.json({ user: { id: resp.id, name: resp.nome, email: "", role, pages } });
    const maxAge = 60 * 60 * 24 * 7;
    response.cookies.set("session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge, path: "/" });
    response.cookies.set("user-meta", JSON.stringify({ pages: pages ?? null }), { httpOnly: false, maxAge, path: "/" });
    return response;
  }

  return NextResponse.json({ error: "Credenciais inválidas" }, { status: 401 });
}
