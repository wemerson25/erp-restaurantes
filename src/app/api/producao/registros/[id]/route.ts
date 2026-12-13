import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  await prisma.$executeRawUnsafe(
    `UPDATE "RegistroTempoPrato"
     SET fim=CURRENT_TIMESTAMP,
         status='CONCLUIDO',
         tempoMinutos=(julianday(CURRENT_TIMESTAMP) - julianday(inicio)) * 1440,
         "updatedAt"=CURRENT_TIMESTAMP
     WHERE id=? AND status='EM_ANDAMENTO'`,
    id,
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.$executeRawUnsafe(`DELETE FROM "RegistroTempoPrato" WHERE id=?`, id);
  return NextResponse.json({ ok: true });
}
