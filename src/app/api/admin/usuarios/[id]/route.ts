import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session?.role !== "ADMIN") return NextResponse.json({ error: "Não autorizado" }, { status: 403 });

  const { id } = await params;
  // pages: string[] | null — null means full access
  const { source, role, ativo, pages, senha } = await req.json();
  const pagesJson = pages && pages.length > 0 ? JSON.stringify(pages) : null;

  if (source === "user") {
    const updates: string[] = [];
    const values: unknown[] = [];
    if (role !== undefined) { updates.push('"role"=?'); values.push(role); }
    if (pages !== undefined) { updates.push('"pages"=?'); values.push(pagesJson); }
    if (updates.length > 0) {
      values.push(id);
      await prisma.$executeRawUnsafe(`UPDATE "User" SET ${updates.join(",")} WHERE id=?`, ...values);
    }
  } else {
    const updates: string[] = [];
    const values: unknown[] = [];
    if (role !== undefined) { updates.push('"permissao"=?'); values.push(role); }
    if (ativo !== undefined) { updates.push('"ativo"=?'); values.push(ativo ? 1 : 0); }
    if (pages !== undefined) { updates.push('"pages"=?'); values.push(pagesJson); }
    if (senha) { updates.push('"senha"=?'); values.push(senha); }
    if (updates.length > 0) {
      values.push(id);
      await prisma.$executeRawUnsafe(`UPDATE "Responsavel" SET ${updates.join(",")} WHERE id=?`, ...values);
    }
  }

  return NextResponse.json({ ok: true });
}
