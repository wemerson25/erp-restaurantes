import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureLimpezaTables, getRestauranteAtendimento } from "@/lib/limpeza-setup";
import { carregarSemana } from "@/lib/escala-atendimento-semana";
import { imagemEscalaAtendimento } from "@/lib/escala-atendimento-imagem";

export const maxDuration = 60;

// PNG da escala do atendimento da semana, no formato para mandar no WhatsApp.
// ?semanaInicio=YYYY-MM-DD (segunda)
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const semanaInicio = req.nextUrl.searchParams.get("semanaInicio");
  if (!semanaInicio || !/^\d{4}-\d{2}-\d{2}$/.test(semanaInicio)) {
    return NextResponse.json({ error: "semanaInicio (YYYY-MM-DD) é obrigatório" }, { status: 400 });
  }
  try {
    await ensureLimpezaTables();
    const rest = await getRestauranteAtendimento();
    if (!rest) return NextResponse.json({ error: "Restaurante não encontrado" }, { status: 404 });
    const semana = await carregarSemana(rest.id, semanaInicio);
    return imagemEscalaAtendimento(semana, semanaInicio, rest.nome);
  } catch (e) {
    return NextResponse.json({ error: "Erro ao gerar imagem", detail: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
