import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();

  const allowed = ["sn", "apelido", "ativo"];
  const updates: string[] = [];
  const values: unknown[] = [];

  for (const key of allowed) {
    if (body[key] !== undefined) {
      updates.push(`"${key}"=?`);
      values.push(key === "ativo" ? (body[key] ? 1 : 0) : body[key]);
    }
  }

  if (updates.length === 0) return NextResponse.json({ error: "Nada a atualizar" }, { status: 400 });

  updates.push('"updatedAt"=CURRENT_TIMESTAMP');
  values.push(id);

  await prisma.$executeRawUnsafe(`UPDATE "MaquinaCartao" SET ${updates.join(",")} WHERE id=?`, ...values);
  return NextResponse.json({ ok: true });
}
