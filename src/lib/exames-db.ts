import { prisma } from "./prisma";
import { ensureRhExtrasTables } from "./rh-extras-setup";
import { situacaoAso, type SituacaoAso } from "./exames";

export interface AsoColaborador {
  funcionarioId: string;
  nome: string;
  cargo: string;
  restaurante: string;
  dataAdmissao: string;
  situacao: SituacaoAso;
  validade: string | null;
  dias: number | null;
  ultimoTipo: string | null;
  ultimaData: string | null;
}

/** Situação do ASO de todos os colaboradores ativos (inclui férias e aviso prévio). */
export async function listarSituacaoAso(): Promise<AsoColaborador[]> {
  await ensureRhExtrasTables();
  const [funcs, exames] = await Promise.all([
    prisma.funcionario.findMany({
      where: { status: { in: ["ATIVO", "FERIAS", "AVISO_PREVIO"] } },
      select: { id: true, nome: true, dataAdmissao: true, cargo: { select: { nome: true } }, restaurante: { select: { nome: true } } },
      orderBy: { nome: "asc" },
    }),
    prisma.$queryRawUnsafe<{ funcionarioId: string; tipo: string; dataExame: string; dataValidade: string | null }[]>(
      `SELECT funcionarioId, tipo, dataExame, dataValidade FROM "ExameOcupacional"`,
    ),
  ]);
  return funcs.map((f) => {
    const ex = exames.filter((e) => e.funcionarioId === f.id);
    const s = situacaoAso(ex);
    const ultimo = [...ex].sort((a, b) => b.dataExame.localeCompare(a.dataExame))[0];
    return {
      funcionarioId: f.id, nome: f.nome, cargo: f.cargo.nome, restaurante: f.restaurante.nome,
      dataAdmissao: f.dataAdmissao.toISOString().slice(0, 10),
      ...s, ultimoTipo: ultimo?.tipo ?? null, ultimaData: ultimo?.dataExame ?? null,
    };
  });
}
