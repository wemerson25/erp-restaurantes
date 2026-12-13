import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularDinheiro, calcularCartao, totaisSemCarteira, valorContagem, type Operacao, type Movimento, type Contagem, type Conciliacao } from "@/lib/caixa-calculos";
import { randomUUID } from "crypto";

type ContagemRow = Contagem & { momento: "ABERTURA" | "FECHAMENTO"; local: "SEPARADO" | "GAVETA" } & Record<string, unknown>;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "ConferenciaCaixa" WHERE id=?`, id);
  const conferencia = rows[0];
  if (!conferencia) return NextResponse.json({ error: "Não encontrada" }, { status: 404 });

  const [operacoes, movimentos, apontamentos, contagens, conciliacoesMaquinas, pendenciasAbertas] = await Promise.all([
    prisma.$queryRawUnsafe<(Operacao & Record<string, unknown>)[]>(`SELECT * FROM "OperacaoCaixa" WHERE conferenciaCaixaId=? ORDER BY numero ASC`, id),
    prisma.$queryRawUnsafe<(Movimento & Record<string, unknown>)[]>(`SELECT * FROM "MovimentoCaixa" WHERE conferenciaCaixaId=? ORDER BY createdAt ASC`, id),
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "ApontamentoCaixa" WHERE conferenciaCaixaId=?`, id),
    prisma.$queryRawUnsafe<ContagemRow[]>(`SELECT * FROM "ContagemCedulasCaixa" WHERE conferenciaCaixaId=?`, id),
    prisma.$queryRawUnsafe<(Conciliacao & Record<string, unknown>)[]>(`SELECT * FROM "ConciliacaoMaquina" WHERE conferenciaCaixaId=?`, id),
    // Pendências/saídas não lançadas ainda não pagas, de qualquer turno dessa unidade —
    // não só desta conferência — pra reaparecerem até serem quitadas.
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM "ApontamentoCaixa" WHERE restaurante=? AND status='ABERTA' ORDER BY createdAt ASC`,
      (conferencia as { restaurante: string }).restaurante,
    ),
  ]);

  const contagensAbertura = contagens.filter((c) => c.momento === "ABERTURA");
  const contagensFechamento = contagens.filter((c) => c.momento === "FECHAMENTO");
  const dinheiro = calcularDinheiro(contagensAbertura, contagensFechamento, operacoes, movimentos);
  const cartao = calcularCartao(operacoes, conciliacoesMaquinas);

  return NextResponse.json({
    conferencia,
    operacoes,
    movimentos,
    apontamentos,
    contagens,
    conciliacoesMaquinas,
    pendenciasAbertas,
    dinheiro,
    cartao,
    totaisSemCarteira: totaisSemCarteira(operacoes),
  });
}

type ContagemInput = {
  momento: string; local: string; moedasGuardadas?: number;
  notas200?: number; notas100?: number; notas50?: number; notas20?: number; notas10?: number; notas5?: number; notas2?: number;
  moedas1?: number; moedas050?: number; moedas025?: number; moedas010?: number; moedas005?: number;
};
type ApontamentoInput = { momento: string; tipo: string; descricao?: string; responsavel?: string; data?: string; valor?: number };
type ConciliacaoInput = {
  maquinaId?: string; snManual?: string;
  valorDebito?: number; valorCredito?: number; valorPix?: number; valorVoucher?: number;
  outroRestauranteNome?: string; outroDebito?: number; outroCredito?: number; outroPix?: number; outroVoucher?: number;
};

function numerizarContagem(c: ContagemInput): Contagem {
  return {
    moedasGuardadas: c.moedasGuardadas ?? 0,
    notas200: c.notas200 ?? 0, notas100: c.notas100 ?? 0, notas50: c.notas50 ?? 0, notas20: c.notas20 ?? 0,
    notas10: c.notas10 ?? 0, notas5: c.notas5 ?? 0, notas2: c.notas2 ?? 0,
    moedas1: c.moedas1 ?? 0, moedas050: c.moedas050 ?? 0, moedas025: c.moedas025 ?? 0, moedas010: c.moedas010 ?? 0, moedas005: c.moedas005 ?? 0,
  };
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const { responsavelFechamento, contagens = [], apontamentos = [], conciliacoesMaquinas = [] } = body as {
    responsavelFechamento?: string;
    contagens?: ContagemInput[]; apontamentos?: ApontamentoInput[]; conciliacoesMaquinas?: ConciliacaoInput[];
  };

  const existente = await prisma.$queryRawUnsafe<{ status: string; restaurante: string }[]>(`SELECT status, restaurante FROM "ConferenciaCaixa" WHERE id=?`, id);
  if (existente.length === 0) return NextResponse.json({ error: "Não encontrada" }, { status: 404 });
  if (existente[0].status === "FECHADO") return NextResponse.json({ error: "Conferência já fechada" }, { status: 400 });
  const restaurante = existente[0].restaurante;

  const contagensFechamento = contagens.filter((c) => c.momento === "FECHAMENTO");
  if (contagensFechamento.length === 0) {
    return NextResponse.json({ error: "Contagem de cédulas/moedas do fechamento é obrigatória" }, { status: 400 });
  }

  for (const a of apontamentos) {
    if (!a.descricao && !a.valor) continue;
    if (!a.descricao?.trim()) return NextResponse.json({ error: "Motivo é obrigatório em saída não lançada / devendo" }, { status: 400 });
  }

  // O saldo final conferido não é mais digitado — é a soma da contagem de cédulas/moedas do fechamento.
  const saldoFinalDinheiroConferido = contagensFechamento.reduce((s, c) => s + valorContagem(numerizarContagem(c)), 0);

  await prisma.$executeRawUnsafe(
    `UPDATE "ConferenciaCaixa" SET
       "status"='FECHADO', "responsavelFechamento"=?, "saldoFinalDinheiroConferido"=?,
       "fechadoEm"=CURRENT_TIMESTAMP, "updatedAt"=CURRENT_TIMESTAMP
     WHERE id=?`,
    responsavelFechamento ?? null, saldoFinalDinheiroConferido, id,
  );

  for (const c of contagens) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ContagemCedulasCaixa"
         ("id","conferenciaCaixaId","momento","local","moedasGuardadas",
          "notas200","notas100","notas50","notas20","notas10","notas5","notas2",
          "moedas1","moedas050","moedas025","moedas010","moedas005")
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), id, c.momento, c.local, c.moedasGuardadas ?? 0,
      c.notas200 ?? 0, c.notas100 ?? 0, c.notas50 ?? 0, c.notas20 ?? 0, c.notas10 ?? 0, c.notas5 ?? 0, c.notas2 ?? 0,
      c.moedas1 ?? 0, c.moedas050 ?? 0, c.moedas025 ?? 0, c.moedas010 ?? 0, c.moedas005 ?? 0,
    );
  }

  for (const a of apontamentos) {
    if (!a.descricao && !a.valor) continue;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ApontamentoCaixa" ("id","conferenciaCaixaId","restaurante","momento","tipo","descricao","responsavel","data","valor")
       VALUES (?,?,?,?,?,?,?,?,?)`,
      randomUUID(), id, restaurante, a.momento, a.tipo, a.descricao ?? null, a.responsavel ?? null, a.data ?? null, a.valor ?? 0,
    );
  }

  for (const c of conciliacoesMaquinas) {
    if (!c.maquinaId && !c.snManual) continue;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ConciliacaoMaquina"
         ("id","conferenciaCaixaId","maquinaId","snManual","valorDebito","valorCredito","valorPix","valorVoucher",
          "outroRestauranteNome","outroDebito","outroCredito","outroPix","outroVoucher")
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), id, c.maquinaId ?? null, c.snManual ?? null,
      c.valorDebito ?? 0, c.valorCredito ?? 0, c.valorPix ?? 0, c.valorVoucher ?? 0,
      c.outroRestauranteNome ?? null, c.outroDebito ?? 0, c.outroCredito ?? 0, c.outroPix ?? 0, c.outroVoucher ?? 0,
    );
  }

  return NextResponse.json({ ok: true });
}
