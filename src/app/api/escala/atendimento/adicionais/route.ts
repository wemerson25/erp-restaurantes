import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getRestauranteAtendimento } from "@/lib/limpeza-setup";
import { listarTarefasAdicionais, salvarTarefaAdicional, excluirTarefaAdicional, validarTarefa, ehSemanaValida } from "@/lib/tarefas-adicionais-db";

// Cadastro das tarefas adicionais do atendimento. Cada tarefa vale só para a semana em que foi
// cadastrada (semanaInicio = segunda); na semana seguinte precisa ser cadastrada de novo.
// { nome, peso, dias: [0..6], periodo: ALMOCO|JANTAR|QUALQUER, caixaPode, permiteDupla, ativo }
// GET ?semanaInicio= · POST { semanaInicio, ... } cria · PUT { id, ... } edita · DELETE ?id= exclui

async function contexto() {
  const session = await getSession();
  if (!session) return { erro: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) };
  const rest = await getRestauranteAtendimento();
  if (!rest) return { erro: NextResponse.json({ error: "Restaurante não encontrado" }, { status: 404 }) };
  return { rest };
}

const semanaInvalida = () => NextResponse.json({ error: "Informe semanaInicio (segunda-feira, YYYY-MM-DD)" }, { status: 400 });

export async function GET(req: NextRequest) {
  const { erro, rest } = await contexto();
  if (erro) return erro;
  const semanaInicio = req.nextUrl.searchParams.get("semanaInicio");
  if (!ehSemanaValida(semanaInicio)) return semanaInvalida();
  return NextResponse.json({ tarefas: await listarTarefasAdicionais(rest.id, semanaInicio) });
}

export async function POST(req: NextRequest) {
  const { erro, rest } = await contexto();
  if (erro) return erro;
  const body = await req.json();
  if (!ehSemanaValida(body.semanaInicio)) return semanaInvalida();
  const t = validarTarefa(body);
  if (typeof t === "string") return NextResponse.json({ error: t }, { status: 400 });
  await salvarTarefaAdicional(rest.id, null, t, body.semanaInicio);
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function PUT(req: NextRequest) {
  const { erro, rest } = await contexto();
  if (erro) return erro;
  const body = await req.json();
  if (typeof body.id !== "string") return NextResponse.json({ error: "Informe o id" }, { status: 400 });
  const t = validarTarefa(body);
  if (typeof t === "string") return NextResponse.json({ error: t }, { status: 400 });
  const n = await salvarTarefaAdicional(rest.id, body.id, t);
  if (!n) return NextResponse.json({ error: "Tarefa não encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const { erro, rest } = await contexto();
  if (erro) return erro;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Informe o id" }, { status: 400 });
  await excluirTarefaAdicional(rest.id, id);
  return NextResponse.json({ ok: true });
}
