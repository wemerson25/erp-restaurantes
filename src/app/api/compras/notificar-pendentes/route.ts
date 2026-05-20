import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureComprasTables } from "@/lib/compras-setup";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buildWhatsappMsg } from "@/lib/whatsapp-templates";

type PendingRow = {
  id: string;
  titulo: string;
  urgencia: string;
  createdAt: string;
  updatedAt: string;
  respNome: string;
  respTelefone: string;
};

const TRES_DIAS = `datetime('now', '-3 days')`;

const SQL_TAREFAS = `
  SELECT t.id, t.titulo, t.prioridade AS urgencia, t.createdAt, t.updatedAt,
         r.nome AS respNome, r.telefone AS respTelefone
  FROM "Tarefa" t, "Responsavel" r
  WHERE t.responsavelId = r.id
    AND r.ativo = 1 AND r.telefone != ''
    AND t.status NOT IN ('CONCLUIDA','CANCELADA')
    AND t.updatedAt < ${TRES_DIAS}
    AND (t.ultimaNotificacao IS NULL OR t.ultimaNotificacao < ${TRES_DIAS})
`;

const SQL_COMPRAS = `
  SELECT c.id, c.titulo, c.urgencia, c.createdAt, c.updatedAt,
         r.nome AS respNome, r.telefone AS respTelefone
  FROM "RequisicaoCompra" c, "Responsavel" r
  WHERE c.responsavelId = r.id
    AND r.ativo = 1 AND r.telefone != ''
    AND c.status NOT IN ('CONCLUIDA','CANCELADO','RECUSADA')
    AND c.updatedAt < ${TRES_DIAS}
    AND (c.ultimaNotificacao IS NULL OR c.ultimaNotificacao < ${TRES_DIAS})
`;

const SQL_SERVICOS = `
  SELECT s.id, s.titulo, s.urgencia, s.createdAt, s.updatedAt,
         r.nome AS respNome, r.telefone AS respTelefone
  FROM "RequisicaoServico" s, "Responsavel" r
  WHERE s.responsavelId = r.id
    AND r.ativo = 1 AND r.telefone != ''
    AND s.status NOT IN ('CONCLUIDA','CANCELADO')
    AND s.updatedAt < ${TRES_DIAS}
    AND (s.ultimaNotificacao IS NULL OR s.ultimaNotificacao < ${TRES_DIAS})
`;

export async function GET(req: NextRequest) {
  // Verify Vercel cron secret
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureComprasTables();

  const [tarefas, compras, servicos] = await Promise.all([
    prisma.$queryRawUnsafe<PendingRow[]>(SQL_TAREFAS),
    prisma.$queryRawUnsafe<PendingRow[]>(SQL_COMPRAS),
    prisma.$queryRawUnsafe<PendingRow[]>(SQL_SERVICOS),
  ]);

  let sent = 0;
  const erros: string[] = [];

  const notificar = async (
    rows: PendingRow[],
    tipo: "tarefa" | "compra" | "servico",
    table: string,
  ) => {
    for (const item of rows) {
      const msg = buildWhatsappMsg({
        nome: item.respNome, titulo: item.titulo,
        urgencia: item.urgencia, tipo,
        createdAt: item.createdAt, updatedAt: item.updatedAt,
        isReminder: true,
      });
      const r = await sendWhatsAppText(item.respTelefone, msg);
      if (r.ok) {
        await prisma.$executeRawUnsafe(
          `UPDATE "${table}" SET ultimaNotificacao=CURRENT_TIMESTAMP WHERE id=?`, item.id,
        );
        sent++;
      } else {
        erros.push(`${item.id}: ${r.error}`);
      }
    }
  };

  await notificar(tarefas,  "tarefa",  "Tarefa");
  await notificar(compras,  "compra",  "RequisicaoCompra");
  await notificar(servicos, "servico", "RequisicaoServico");

  return NextResponse.json({
    ok: true, sent,
    detalhes: { tarefas: tarefas.length, compras: compras.length, servicos: servicos.length },
    erros: erros.length ? erros : undefined,
  });
}
