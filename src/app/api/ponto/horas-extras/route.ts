import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensurePontoColumns } from "@/lib/ponto-setup";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month"); // YYYY-MM
  if (!month) return NextResponse.json({ error: "month obrigatório" }, { status: 400 });

  const [y, m] = month.split("-").map(Number);
  const dataInicio = new Date(y, m - 1, 1);
  const dataFim = new Date(y, m, 0, 23, 59, 59);

  const registros = await prisma.registroPonto.findMany({
    where: { data: { gte: dataInicio, lte: dataFim } },
    include: {
      funcionario: {
        select: {
          id: true,
          nome: true,
          matricula: true,
          cargo: { select: { nome: true } },
          restaurante: { select: { nome: true } },
        },
      },
    },
    orderBy: { data: "asc" },
  });

  type Entry = {
    funcionario: { id: string; nome: string; matricula: string; cargo: { nome: string }; restaurante: { nome: string } };
    diasTrabalhados: number;
    horasTrabalhadas: number;
    carga: number;
    horasNormais: number;
    horasFaltas: number;
    horasNoturnas: number;
    horasExtraNoturnas: number;
    horasExtras: number;
  };

  const map = new Map<string, Entry>();

  for (const r of registros) {
    const f = r.funcionario;
    if (!map.has(f.id)) {
      map.set(f.id, {
        funcionario: f, diasTrabalhados: 0, horasTrabalhadas: 0, carga: 0,
        horasNormais: 0, horasFaltas: 0, horasNoturnas: 0, horasExtraNoturnas: 0, horasExtras: 0,
      });
    }
    const e = map.get(f.id)!;
    if ((r.horasTrabalhadas ?? 0) > 0) e.diasTrabalhados += 1;
    e.horasTrabalhadas += r.horasTrabalhadas ?? 0;
    e.carga += (r.horasNormais ?? 0) + (r.horasFaltas ?? 0);
    e.horasNormais += r.horasNormais ?? 0;
    e.horasFaltas += r.horasFaltas ?? 0;
    e.horasNoturnas += r.horasNoturnas ?? 0;
    e.horasExtraNoturnas += r.horasExtraNoturnas ?? 0;
    e.horasExtras += r.horasExtras ?? 0;
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const result = [...map.values()]
    .map((e) => ({
      ...e,
      horasTrabalhadas: round2(e.horasTrabalhadas),
      carga: round2(e.carga),
      horasNormais: round2(e.horasNormais),
      horasFaltas: round2(e.horasFaltas),
      horasNoturnas: round2(e.horasNoturnas),
      horasExtraNoturnas: round2(e.horasExtraNoturnas),
      horasExtras: round2(e.horasExtras),
    }))
    .sort((a, b) => b.horasExtras - a.horasExtras);

  return NextResponse.json(result);
}
