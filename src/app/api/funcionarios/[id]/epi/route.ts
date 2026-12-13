import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureRhExtrasTables } from "@/lib/rh-extras-setup";
import { registrarAuditoria } from "@/lib/audit";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

interface Body {
  data: string; categoria?: string; item: string; quantidade?: number;
  tamanho?: string; ca?: string; devolvidoEm?: string | null; observacoes?: string;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  return NextResponse.json(await prisma.$queryRawUnsafe(
    `SELECT * FROM "EntregaEpi" WHERE funcionarioId = ? ORDER BY data DESC, createdAt DESC`, id,
  ));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const b = await req.json() as Body;
  if (!DATA.test(b.data ?? "") || !b.item?.trim()) return NextResponse.json({ error: "Informe data e item" }, { status: 400 });
  const entregaId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "EntregaEpi" (id, funcionarioId, data, categoria, item, quantidade, tamanho, ca, devolvidoEm, observacoes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    entregaId, id, b.data, b.categoria === "UNIFORME" ? "UNIFORME" : "EPI", b.item.trim(),
    Math.max(1, Math.round(Number(b.quantidade) || 1)), b.tamanho || null, b.ca || null,
    b.devolvidoEm && DATA.test(b.devolvidoEm) ? b.devolvidoEm : null, b.observacoes || null,
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "EPI", entidadeId: entregaId, acao: "CRIAR", resumo: `Entrega: ${b.quantidade ?? 1}× ${b.item.trim()} em ${b.data}` });
  return NextResponse.json({ id: entregaId }, { status: 201 });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const entregaId = req.nextUrl.searchParams.get("entregaId");
  const b = await req.json() as Body;
  if (!entregaId || !DATA.test(b.data ?? "") || !b.item?.trim()) return NextResponse.json({ error: "Informe data e item" }, { status: 400 });
  await prisma.$executeRawUnsafe(
    `UPDATE "EntregaEpi" SET data=?, categoria=?, item=?, quantidade=?, tamanho=?, ca=?, devolvidoEm=?, observacoes=? WHERE id=? AND funcionarioId=?`,
    b.data, b.categoria === "UNIFORME" ? "UNIFORME" : "EPI", b.item.trim(), Math.max(1, Math.round(Number(b.quantidade) || 1)),
    b.tamanho || null, b.ca || null, b.devolvidoEm && DATA.test(b.devolvidoEm) ? b.devolvidoEm : null, b.observacoes || null, entregaId, id,
  );
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "EPI", entidadeId: entregaId, acao: "ALTERAR", resumo: `Entrega de ${b.item.trim()} alterada${b.devolvidoEm ? ` — devolvido em ${b.devolvidoEm}` : ""}` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureRhExtrasTables();
  const { id } = await params;
  const entregaId = req.nextUrl.searchParams.get("entregaId");
  if (!entregaId) return NextResponse.json({ error: "entregaId obrigatório" }, { status: 400 });
  await prisma.$executeRawUnsafe(`DELETE FROM "EntregaEpi" WHERE id=? AND funcionarioId=?`, entregaId, id);
  await registrarAuditoria({ usuario: session.name, funcionarioId: id, entidade: "EPI", entidadeId: entregaId, acao: "EXCLUIR", resumo: "Entrega de EPI/uniforme excluída" });
  return NextResponse.json({ ok: true });
}
