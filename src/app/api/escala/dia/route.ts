import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureEscalaTables } from "@/lib/escala-setup";

// Define de uma vez o dia de um colaborador na escala semanal (usado pelos botões rápidos A/J/F):
// PUT { funcionarioId, restauranteId, data: "YYYY-MM-DD", entradas: [{ setor, turno }] }
// O que já existe e continua na lista é mantido (com horários/observação); o resto é apagado
// e o que falta é criado. Devolve as entradas do dia no mesmo formato do GET /api/escala.

const TURNOS = new Set(["ALMOCO", "JANTAR", "INTEGRAL", "FOLGA", "FOLGA_B", "FERIAS", "ATESTADO", "AUSENTE"]);

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    await ensureEscalaTables();
    const { funcionarioId, restauranteId, data, entradas } = await req.json();
    if (typeof funcionarioId !== "string" || typeof restauranteId !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data ?? "") || !Array.isArray(entradas)) {
      return NextResponse.json({ error: "Informe funcionarioId, restauranteId, data (YYYY-MM-DD) e entradas" }, { status: 400 });
    }
    const desejadas = new Map<string, { setor: string; turno: string }>();
    for (const e of entradas) {
      if (typeof e?.setor !== "string" || !e.setor || !TURNOS.has(e?.turno)) {
        return NextResponse.json({ error: "Entrada inválida" }, { status: 400 });
      }
      desejadas.set(`${e.setor}|${e.turno}`, { setor: e.setor, turno: e.turno });
    }

    const func = await prisma.funcionario.findFirst({ where: { id: funcionarioId, restauranteId }, select: { id: true } });
    if (!func) return NextResponse.json({ error: "Colaborador não encontrado neste restaurante" }, { status: 404 });

    const ini = new Date(`${data}T00:00:00Z`), fim = new Date(`${data}T23:59:59.999Z`);
    const where = { funcionarioId, restauranteId, data: { gte: ini, lte: fim } };

    await prisma.$transaction(async (tx) => {
      const atuais = await tx.schedule.findMany({ where });
      const manter = new Set<string>();
      const apagar: string[] = [];
      for (const s of atuais) {
        const k = `${s.setor}|${s.turno}`;
        if (desejadas.has(k) && !manter.has(k)) manter.add(k);
        else apagar.push(s.id);
      }
      if (apagar.length) await tx.schedule.deleteMany({ where: { id: { in: apagar } } });
      const dataDate = new Date(`${data}T12:00:00Z`);
      for (const [k, e] of desejadas) {
        if (manter.has(k)) continue;
        await tx.schedule.create({ data: { funcionarioId, restauranteId, data: dataDate, setor: e.setor, turno: e.turno } });
      }
    });

    const finais = await prisma.schedule.findMany({
      where, include: { funcionario: { select: { nome: true, status: true } } }, orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      entradas: finais.map((s) => ({
        id: s.id, funcionarioId: s.funcionarioId, funcionarioNome: s.funcionario.nome, funcionarioStatus: s.funcionario.status,
        restauranteId: s.restauranteId, data: s.data.toISOString().slice(0, 10), setor: s.setor, turno: s.turno,
        horarioEntrada: s.horarioEntrada, horarioSaida: s.horarioSaida, observacao: s.observacao,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao salvar o dia", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
