import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getRestauranteAtendimento } from "@/lib/limpeza-setup";
import { gerarTarefas, addDias } from "@/lib/escala-atendimento";
import { gerarAdicionaisSemana } from "@/lib/tarefas-adicionais-db";

export const maxDuration = 60;

// Atribui as tarefas automaticamente.
// { data } → redistribui aquele dia (mantém ajustes manuais válidos)
// { semanaInicio } → distribui os dias da semana que ainda não têm tarefas
// { semanaInicio, refazerTudo: true } → redistribui a semana inteira
// Com semanaInicio, as tarefas adicionais da semana também são distribuídas (à parte da limpeza).
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const rest = await getRestauranteAtendimento();
  if (!rest) return NextResponse.json({ error: "Restaurante não encontrado" }, { status: 404 });

  const body = await req.json();
  const ok = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  try {
    if (ok(body.data)) return NextResponse.json(await gerarTarefas(rest.id, [body.data], false));
    if (ok(body.semanaInicio)) {
      const datas = Array.from({ length: 7 }, (_, i) => addDias(body.semanaInicio, i));
      const limpeza = await gerarTarefas(rest.id, datas, !body.refazerTudo);
      const adicionais = await gerarAdicionaisSemana(rest.id, body.semanaInicio, !body.refazerTudo);
      return NextResponse.json({ ...limpeza, adicionais });
    }
    return NextResponse.json({ error: "Informe data ou semanaInicio" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao gerar tarefas", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
