import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";
import { ensureComprasTables } from "@/lib/compras-setup";
import { randomUUID } from "crypto";

// Tipos do formulário de integração → tipos usados na ficha do funcionário (DOC_TIPOS)
function tipoFuncionarioDoc(tipoIntegracao: string): string {
  if (tipoIntegracao === "RG_FRENTE") return "rg_frente";
  if (tipoIntegracao === "RG_VERSO") return "rg_verso";
  if (tipoIntegracao === "COMPROVANTE") return "comprovante";
  if (tipoIntegracao === "CERTIDAO") return "certidao_dependente";
  const m = tipoIntegracao.match(/^CERTIDAO_(\d+)$/);
  if (m) return `certidao_dependente_${m[1]}`;
  return tipoIntegracao;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await Promise.all([ensureFuncionarioColumns(), ensureComprasTables()]);

  const { id } = await params;
  const { integracaoId } = await req.json();

  const docs = await prisma.$queryRawUnsafe<{ tipo: string; nome: string; dados: string; mimeType: string }[]>(
    `SELECT tipo, nome, dados, mimeType FROM "IntegracaoDoc" WHERE integracaoId=? ORDER BY createdAt ASC`,
    integracaoId,
  );

  for (const doc of docs) {
    const tipo = tipoFuncionarioDoc(doc.tipo);
    await prisma.$executeRawUnsafe(
      `DELETE FROM "FuncionarioDoc" WHERE funcionarioId=? AND tipo=?`,
      id, tipo,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "FuncionarioDoc" (id, funcionarioId, tipo, nome, dados, mimeType) VALUES (?,?,?,?,?,?)`,
      randomUUID(), id, tipo, doc.nome, doc.dados, doc.mimeType,
    );
  }

  // Dependentes informados na integração → cadastro de Dependente (salário-família / IRRF)
  const [integ] = await prisma.$queryRawUnsafe<{ dependentes: string | null }[]>(
    `SELECT dependentes FROM "Integracao" WHERE id=?`, integracaoId,
  );
  let dependentesCriados = 0;
  if (integ?.dependentes) {
    let lista: { nome: string; dataNascimento: string; cpf: string | null; invalido: boolean }[] = [];
    try { lista = JSON.parse(integ.dependentes); } catch { /* JSON inválido — ignora */ }
    const existentes = await prisma.dependente.findMany({ where: { funcionarioId: id }, select: { nome: true } });
    const jaTem = new Set(existentes.map((d) => d.nome.trim().toLowerCase()));
    for (const d of lista) {
      if (!d?.nome || !d?.dataNascimento || jaTem.has(d.nome.trim().toLowerCase())) continue;
      await prisma.dependente.create({
        data: {
          funcionarioId: id,
          nome: d.nome,
          cpf: d.cpf || null,
          dataNascimento: new Date(d.dataNascimento),
          parentesco: "FILHO",
          invalido: !!d.invalido,
        },
      });
      dependentesCriados++;
    }
  }

  return NextResponse.json({ ok: true, copied: docs.length, dependentesCriados });
}
