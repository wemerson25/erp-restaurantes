import { prisma } from "@/lib/prisma";
import { ensureFuncionarioColumns } from "@/lib/funcionario-setup";

type DesligamentoSnapshot = {
  setores: string[];
  schedules: { id: string; status: string }[];
  componentesSalariais: string[];
  folgasExtra: string[];
};

/**
 * Ao inativar um funcionário, remove vínculos operacionais que só fazem sentido pra quem
 * ainda trabalha na empresa (setores em que pode ser escalado, escalas futuras) e inativa
 * benefícios em aberto (componentes salariais extras, folgas benefício ainda não usadas) —
 * mantém intacto todo o histórico (ponto, férias, advertências, holerites, folha) por exigência
 * legal. O estado anterior é salvo em `desligamentoSnapshot` pra permitir desfazer o desligamento.
 */
export async function desligarFuncionario(funcionarioId: string) {
  await ensureFuncionarioColumns();

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const [setores, schedules, componentesAtivos, folgasDisponiveis] = await Promise.all([
    prisma.funcionarioSetor.findMany({ where: { funcionarioId }, select: { setor: true } }),
    prisma.schedule.findMany({
      where: { funcionarioId, data: { gte: hoje }, status: { not: "CANCELADA" } },
      select: { id: true, status: true },
    }),
    prisma.componenteSalarial.findMany({ where: { funcionarioId, ativo: true }, select: { id: true } }),
    prisma.folgaBeneficioExtra.findMany({ where: { funcionarioId, status: "DISPONIVEL" }, select: { id: true } }),
  ]);

  const snapshot: DesligamentoSnapshot = {
    setores: setores.map((s) => s.setor),
    schedules: schedules.map((s) => ({ id: s.id, status: s.status })),
    componentesSalariais: componentesAtivos.map((c) => c.id),
    folgasExtra: folgasDisponiveis.map((f) => f.id),
  };

  await prisma.funcionarioSetor.deleteMany({ where: { funcionarioId } });

  if (schedules.length > 0) {
    await prisma.schedule.updateMany({
      where: { id: { in: schedules.map((s) => s.id) } },
      data: { status: "CANCELADA" },
    });
  }

  if (componentesAtivos.length > 0) {
    await prisma.componenteSalarial.updateMany({
      where: { id: { in: componentesAtivos.map((c) => c.id) } },
      data: { ativo: false },
    });
  }

  if (folgasDisponiveis.length > 0) {
    await prisma.folgaBeneficioExtra.updateMany({
      where: { id: { in: folgasDisponiveis.map((f) => f.id) } },
      data: { status: "CANCELADA" },
    });
  }

  await prisma.funcionario.update({
    where: { id: funcionarioId },
    data: { desligamentoSnapshot: JSON.stringify(snapshot) },
  });
}

/**
 * Desfaz um desligamento: volta o funcionário pra ATIVO, limpa dados de demissão e
 * restaura tudo que `desligarFuncionario` havia inativado (setores, escalas futuras,
 * componentes salariais e folgas benefício), usando o snapshot salvo no momento do desligamento.
 */
export async function reverterDesligamento(funcionarioId: string) {
  await ensureFuncionarioColumns();

  const funcionario = await prisma.funcionario.findUnique({
    where: { id: funcionarioId },
    select: { status: true, desligamentoSnapshot: true },
  });
  if (!funcionario) throw new Error("Funcionário não encontrado");
  if (funcionario.status !== "DEMITIDO" && funcionario.status !== "AVISO_PREVIO") {
    throw new Error("Funcionário não está desligado");
  }

  const snapshot: DesligamentoSnapshot | null = funcionario.desligamentoSnapshot
    ? JSON.parse(funcionario.desligamentoSnapshot)
    : null;

  if (snapshot) {
    if (snapshot.setores.length > 0) {
      const existentes = await prisma.funcionarioSetor.findMany({
        where: { funcionarioId, setor: { in: snapshot.setores } },
        select: { setor: true },
      });
      const jaExiste = new Set(existentes.map((s) => s.setor));
      const faltantes = snapshot.setores.filter((setor) => !jaExiste.has(setor));
      if (faltantes.length > 0) {
        await prisma.funcionarioSetor.createMany({
          data: faltantes.map((setor) => ({ funcionarioId, setor })),
        });
      }
    }

    for (const original of snapshot.schedules) {
      await prisma.schedule.updateMany({
        where: { id: original.id, status: "CANCELADA" },
        data: { status: original.status },
      });
    }

    if (snapshot.componentesSalariais.length > 0) {
      await prisma.componenteSalarial.updateMany({
        where: { id: { in: snapshot.componentesSalariais }, ativo: false },
        data: { ativo: true },
      });
    }

    if (snapshot.folgasExtra.length > 0) {
      await prisma.folgaBeneficioExtra.updateMany({
        where: { id: { in: snapshot.folgasExtra }, status: "CANCELADA" },
        data: { status: "DISPONIVEL" },
      });
    }
  }

  return prisma.funcionario.update({
    where: { id: funcionarioId },
    data: {
      status: "ATIVO",
      dataDemissao: null,
      tipoDemissao: null,
      desligamentoSnapshot: null,
    },
    include: { restaurante: { select: { nome: true } }, cargo: { select: { nome: true } } },
  });
}
