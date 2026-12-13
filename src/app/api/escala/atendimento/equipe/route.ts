import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureLimpezaTables, getRestauranteAtendimento } from "@/lib/limpeza-setup";
import { salvarEquipe, idsElegiveisAtendimento, elegiveisOutrasLojas, idDiarista, type MembroExtra } from "@/lib/escala-atendimento";
import { temAlmoco } from "@/lib/limpeza-atribuicao";

// Define quem trabalha num período:
// { data, periodo: "ALMOCO"|"JANTAR", caixaId, daLoja: id[], outrasLojas: id[], diaristas: nome[] }
// caixaId pode ser um id da loja, de outra loja ou "D:NOME" (diarista).
export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensureLimpezaTables();
  const rest = await getRestauranteAtendimento();
  if (!rest) return NextResponse.json({ error: "Restaurante não encontrado" }, { status: 404 });

  const body = await req.json();
  const { data, periodo } = body;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data ?? "") || !["ALMOCO", "JANTAR"].includes(periodo)) {
    return NextResponse.json({ error: "Informe data (YYYY-MM-DD) e periodo (ALMOCO/JANTAR)" }, { status: 400 });
  }
  if (periodo === "ALMOCO" && !temAlmoco(data)) {
    return NextResponse.json({ error: "Não há almoço aos sábados e domingos" }, { status: 400 });
  }
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);
  // compatível com o formato anterior (atendimentoIds)
  const daLoja = [...new Set([...lista(body.daLoja), ...lista(body.atendimentoIds)])];
  const outras = [...new Set(lista(body.outrasLojas))];
  const diaristas = [...new Map(lista(body.diaristas).map((n) => [idDiarista(n), n.trim()])).values()];
  const caixaId = typeof body.caixaId === "string" && body.caixaId ? body.caixaId : null;

  const [elegiveis, outrasElegiveis] = await Promise.all([idsElegiveisAtendimento(rest.id), elegiveisOutrasLojas(rest.id)]);
  const outrasMap = new Map(outrasElegiveis.map((f) => [f.id, f]));
  if (daLoja.some((id) => !elegiveis.has(id)) || outras.some((id) => !outrasMap.has(id))) {
    return NextResponse.json({ error: "Cozinha e sushibar não entram na escala do atendimento" }, { status: 400 });
  }
  const todos = new Set([...daLoja, ...outras, ...diaristas.map(idDiarista)]);
  if (caixaId && !todos.has(caixaId)) {
    return NextResponse.json({ error: "O caixa precisa estar na equipe do período" }, { status: 400 });
  }

  const extras: MembroExtra[] = [
    ...outras.map((id) => ({ tipo: "OUTRA_LOJA" as const, funcionarioId: id, nome: `${outrasMap.get(id)!.nome}` })),
    ...diaristas.map((nome) => ({ tipo: "DIARISTA" as const, nome })),
  ];
  try {
    await salvarEquipe(rest.id, data, periodo, caixaId, daLoja, extras);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Erro ao salvar equipe", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
