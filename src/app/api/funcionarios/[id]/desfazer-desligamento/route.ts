import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dispararEvento } from "@/lib/notificacao-config";
import { reverterDesligamento } from "@/lib/desvincular-funcionario";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const { id } = await params;

  try {
    const funcionario = await reverterDesligamento(id);

    await dispararEvento(
      "DEMISSAO",
      [
        `↩️ *Desligamento Revertido*\n`,
        `Colaborador: *${funcionario.nome}*`,
        `Cargo: ${funcionario.cargo.nome}`,
        `Restaurante: ${funcionario.restaurante.nome}`,
        `Colaborador reativado no sistema — todas as informações foram restauradas.`,
        `\n_RH — Grupo Ykedin_`,
      ].join("\n"),
    );

    return NextResponse.json(funcionario);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro ao desfazer desligamento" },
      { status: 400 },
    );
  }
}
