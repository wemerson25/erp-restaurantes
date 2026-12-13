import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureLimpezaTables, getRestauranteAtendimento } from "@/lib/limpeza-setup";
import { lerAtribuicoes, addDias } from "@/lib/escala-atendimento";
import { carregarSemana } from "@/lib/escala-atendimento-semana";
import { lerAtribuicoesAdicionais } from "@/lib/tarefas-adicionais-db";

// Semana da escala do atendimento: equipes por dia/período (da Escala Semanal), tarefas
// atribuídas (limpeza e adicionais), alertas e resumo por colaborador.
// ?semanaInicio=YYYY-MM-DD (segunda) · ?resumoInicio=&resumoFim= (padrão: a própria semana)
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  try {
    await ensureLimpezaTables();
    const rest = await getRestauranteAtendimento();
    if (!rest) return NextResponse.json({ error: "Restaurante Ykedin Jacobina (Oriental) não encontrado" }, { status: 404 });

    const sp = req.nextUrl.searchParams;
    const semanaInicio = sp.get("semanaInicio");
    if (!semanaInicio || !/^\d{4}-\d{2}-\d{2}$/.test(semanaInicio)) {
      return NextResponse.json({ error: "semanaInicio (YYYY-MM-DD) é obrigatório" }, { status: 400 });
    }
    const resumoInicio = sp.get("resumoInicio") ?? semanaInicio;
    const resumoFim = sp.get("resumoFim") ?? addDias(semanaInicio, 6);

    const [semana, resumoRows, resumoAdicionaisRows] = await Promise.all([
      carregarSemana(rest.id, semanaInicio),
      lerAtribuicoes(rest.id, resumoInicio, resumoFim),
      lerAtribuicoesAdicionais(rest.id, resumoInicio, resumoFim),
    ]);
    const { semanaFim, tarefas, tarefasAdicionais, daLoja, outrasLojas, nomes, nomeDe, dias, alertasAdicionais } = semana;
    const nomeResumo = (id: string) => (nomeDe.get(id) ?? (id.startsWith("D:") ? id.slice(2) : "(outra loja)")) + (id.startsWith("D:") ? " (diarista)" : "");

    // Resumo por colaborador no período
    const resumo = new Map<string, { funcionarioId: string; nome: string; pesoTotal: number; dias: Set<string>; porTarefa: Record<string, number> }>();
    for (const a of resumoRows) {
      const r = resumo.get(a.funcionarioId) ?? { funcionarioId: a.funcionarioId, nome: nomeResumo(a.funcionarioId), pesoTotal: 0, dias: new Set<string>(), porTarefa: {} };
      r.pesoTotal += a.peso;
      r.dias.add(a.data);
      r.porTarefa[a.tarefaCodigo] = (r.porTarefa[a.tarefaCodigo] ?? 0) + 1;
      resumo.set(a.funcionarioId, r);
    }

    // Tarefas adicionais: equilíbrio à parte
    const resumoAd = new Map<string, { funcionarioId: string; nome: string; quantidade: number; pesoTotal: number; porTarefa: Record<string, number> }>();
    for (const a of resumoAdicionaisRows) {
      const r = resumoAd.get(a.funcionarioId) ?? { funcionarioId: a.funcionarioId, nome: nomeResumo(a.funcionarioId), quantidade: 0, pesoTotal: 0, porTarefa: {} };
      r.quantidade++;
      r.pesoTotal = Math.round((r.pesoTotal + a.peso) * 100) / 100;
      r.porTarefa[a.nome] = (r.porTarefa[a.nome] ?? 0) + 1;
      resumoAd.set(a.funcionarioId, r);
    }

    return NextResponse.json({
      restaurante: rest,
      semanaInicio, semanaFim, resumoInicio, resumoFim,
      tarefas,
      tarefasAdicionais,
      alertasAdicionais,
      resumoAdicionais: [...resumoAd.values()].sort((a, b) => b.pesoTotal - a.pesoTotal),
      // só atendimento/caixa — cozinha e sushibar não entram na escala nem nas tarefas
      funcionarios: daLoja,
      outrasLojas,
      nomes,
      dias,
      resumo: [...resumo.values()]
        .map((r) => ({
          funcionarioId: r.funcionarioId, nome: r.nome, pesoTotal: Math.round(r.pesoTotal * 100) / 100,
          dias: r.dias.size, mediaPorDia: Math.round((r.pesoTotal / r.dias.size) * 100) / 100, porTarefa: r.porTarefa,
        }))
        .sort((a, b) => b.pesoTotal - a.pesoTotal),
    });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao carregar escala do atendimento", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
