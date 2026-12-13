import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { status, pagoPor } = await req.json() as { status?: "ABERTA" | "PAGA"; pagoPor?: string };

  if (status !== "ABERTA" && status !== "PAGA") {
    return NextResponse.json({ error: "status inválido" }, { status: 400 });
  }

  if (status === "PAGA") {
    await prisma.$executeRawUnsafe(
      `UPDATE "ApontamentoCaixa" SET status='PAGA', "pagoEm"=CURRENT_TIMESTAMP, "pagoPor"=? WHERE id=?`,
      pagoPor ?? null, id,
    );
  } else {
    await prisma.$executeRawUnsafe(
      `UPDATE "ApontamentoCaixa" SET status='ABERTA', "pagoEm"=NULL, "pagoPor"=NULL WHERE id=?`,
      id,
    );
  }

  return NextResponse.json({ ok: true });
}
