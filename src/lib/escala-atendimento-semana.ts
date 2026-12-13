import { prisma } from "./prisma";
import { getTarefas } from "./limpeza-setup";
import { lerEquipes, lerAtribuicoes, addDias, elegivelAtendimento, elegiveisOutrasLojas } from "./escala-atendimento";
import { alertasEquipe, partesFechamento, temAlmoco } from "./limpeza-atribuicao";
import { listarTarefasAdicionais, lerAtribuicoesAdicionais } from "./tarefas-adicionais-db";
import { minimoEquipe } from "./tarefas-adicionais";

// Semana da escala do atendimento montada para a tela e para a imagem do WhatsApp:
// equipes por dia/período, folgas, tarefas de limpeza e tarefas adicionais.

const LABEL_FOLGA: Record<string, string> = { FOLGA: "Folga", FOLGA_B: "Folga benefício", FERIAS: "Férias", ATESTADO: "Atestado", AUSENTE: "Ausente" };
const DOW_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export async function carregarSemana(restauranteId: string, semanaInicio: string) {
  const semanaFim = addDias(semanaInicio, 6);
  const ini = new Date(`${semanaInicio}T00:00:00Z`), fim = new Date(`${semanaFim}T23:59:59Z`);

  const [tarefas, { get, nomes: nomesExtras }, atribuicoes, tarefasAdicionais, adicionais, funcionarios, setores, ferias, ausencias, outrasLojas] = await Promise.all([
    getTarefas(restauranteId),
    lerEquipes(restauranteId, semanaInicio, semanaFim),
    lerAtribuicoes(restauranteId, semanaInicio, semanaFim),
    listarTarefasAdicionais(restauranteId, semanaInicio),
    lerAtribuicoesAdicionais(restauranteId, semanaInicio, semanaFim),
    prisma.funcionario.findMany({
      where: { restauranteId, status: { in: ["ATIVO", "AVISO_PREVIO", "FERIAS", "AFASTADO"] } },
      select: { id: true, nome: true, status: true, cargo: { select: { nome: true, departamento: true } } },
      orderBy: { nome: "asc" },
    }),
    prisma.funcionarioSetor.findMany({ where: { funcionario: { restauranteId } }, select: { funcionarioId: true, setor: true } }),
    prisma.ferias.findMany({
      where: { funcionario: { restauranteId }, status: { not: "CANCELADA" }, dataInicio: { lte: fim }, dataFim: { gte: ini } },
      select: { funcionarioId: true, dataInicio: true, dataFim: true },
    }),
    prisma.ausencia.findMany({
      where: { funcionario: { restauranteId }, status: { not: "REPROVADO" }, dataInicio: { lte: fim }, dataFim: { gte: ini } },
      select: { funcionarioId: true, dataInicio: true, dataFim: true, tipo: true },
    }),
    elegiveisOutrasLojas(restauranteId),
  ]);

  const daLoja = funcionarios
    .map((f) => ({
      id: f.id, nome: f.nome, status: f.status, cargo: f.cargo.nome, departamento: f.cargo.departamento,
      setores: setores.filter((s) => s.funcionarioId === f.id).map((s) => s.setor),
    }))
    .filter((f) => elegivelAtendimento(f.setores, f.departamento));

  // nomes de quem não é da loja: emprestados de outra loja e diaristas
  const nomes: Record<string, { nome: string; tipo: "DIARISTA" | "OUTRA_LOJA"; restaurante?: string }> = { ...nomesExtras };
  for (const o of outrasLojas) if (nomes[o.id]) nomes[o.id].restaurante = o.restaurante;
  const nomeDe = new Map<string, string>(funcionarios.map((f) => [f.id, f.nome]));
  for (const o of outrasLojas) nomeDe.set(o.id, o.nome);
  for (const [id, n] of Object.entries(nomes)) nomeDe.set(id, n.nome);
  const dentro = (data: string, a: Date, b: Date) => data >= a.toISOString().slice(0, 10) && data <= b.toISOString().slice(0, 10);

  const tarefasAtivas = tarefasAdicionais.filter((t) => t.ativo);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const data = addDias(semanaInicio, i);
    const e = get(data);
    const doDia = atribuicoes.filter((a) => a.data === data);
    const adicionaisDia = adicionais.filter((a) => a.data === data);
    const indisponiveis: Record<string, string> = {};
    for (const [id, t] of e.folgas) indisponiveis[id] = LABEL_FOLGA[t] ?? t;
    for (const f of ferias) if (dentro(data, f.dataInicio, f.dataFim)) indisponiveis[f.funcionarioId] = "Férias";
    for (const a of ausencias) if (dentro(data, a.dataInicio, a.dataFim)) indisponiveis[a.funcionarioId] = a.tipo.startsWith("FALTA") ? "Falta" : "Atestado/licença";

    // tarefas desatualizadas: alguém com tarefa saiu da equipe, ou o tamanho da equipe mudou
    const fech = doDia.filter((a) => a.periodo === "JANTAR" && a.tarefaCodigo !== "KIDS");
    const desatualizado = (doDia.length > 0 && (
      doDia.some((a) => !e[a.periodo].ids.includes(a.funcionarioId)) ||
      fech.length !== partesFechamento(tarefas, e.JANTAR.ids.length).length
    )) || adicionaisDia.some((a) => !e[a.periodo].ids.includes(a.funcionarioId));
    // quem é do atendimento da loja e não trabalha em nenhum período do dia = folga
    const trabalham = new Set([...e.ALMOCO.ids, ...e.JANTAR.ids]);
    const folgas = daLoja
      .filter((f) => !trabalham.has(f.id))
      .map((f) => ({ funcionarioId: f.id, motivo: indisponiveis[f.id] ?? "Folga" }));
    return {
      data,
      temAlmoco: temAlmoco(data),
      folgas,
      almoco: e.ALMOCO,
      jantar: e.JANTAR,
      indisponiveis,
      atribuicoes: doDia,
      adicionais: adicionaisDia,
      desatualizado,
      alertas: alertasEquipe({ data, almoco: e.ALMOCO.ids, jantar: e.JANTAR.ids, caixaAlmoco: e.ALMOCO.caixa }).map((a) => a.mensagem),
    };
  });

  // ocorrências de tarefas adicionais ativas sem ninguém na semana (não distribuídas ou sem equipe)
  const pendentesAdicionais = tarefasAtivas
    .flatMap((t) => t.dias.map((dow, ocorrencia) => ({ t, dow, ocorrencia })))
    .filter(({ t, ocorrencia }) => !adicionais.some((a) => a.tarefaId === t.id && a.ocorrencia === ocorrencia))
    .map(({ t, dow }) => `${t.nome} (alvo ${DOW_CURTO[dow]}) sem responsável — clique em "Distribuir tarefas da semana"`);
  const avisosAdicionais = adicionais.filter((a) => a.aviso).map((a) => `${a.nome}: ${a.aviso}`);

  return {
    semanaFim, tarefas, tarefasAdicionais: tarefasAdicionais.map((t) => ({ ...t, minimoEquipe: minimoEquipe(t) })),
    daLoja, outrasLojas, nomes, nomeDe, dias, alertasAdicionais: [...pendentesAdicionais, ...avisosAdicionais],
  };
}
