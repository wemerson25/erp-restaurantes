// Tarefas adicionais do atendimento (ex.: porcionar maracujá). Funções puras — o banco fica em
// "tarefas-adicionais-db.ts". Ficam À PARTE do rodízio da limpeza: histórico, peso e equilíbrio
// próprios; a limpeza do dia só entra como desempate (quem já está carregado no dia).
//
// Regras:
//  - Cada tarefa tem um ou mais dias-alvo na semana (seg–dom); cada dia-alvo = uma ocorrência.
//  - Dia escolhido: o mais próximo do alvo (dentro da semana seg–dom) cuja equipe do período tem
//    o tamanho mínimo — 3+ pessoas, ou 2+ se a tarefa "pode ser feita em dupla". Empate de
//    distância → dia com menos tarefas adicionais, equipe maior, dia mais cedo.
//    Se nenhum dia atende, fica no dia mais próximo com alguém disponível e grava um aviso.
//  - Caixa: se a tarefa não pode ser feita pelo caixa, o caixa do período não entra.
//  - Pessoa: 1) não repetir quem fez essa tarefa da última vez, 2) quem tem menos tarefas
//    adicionais no dia, 3) menor peso acumulado de tarefas adicionais (30 dias + semana) somado
//    a meio peso da limpeza do dia.

export type Periodo = "ALMOCO" | "JANTAR";
export type PeriodoTarefa = Periodo | "QUALQUER";

export interface TarefaAdicional {
  id: string;
  nome: string;
  peso: number;
  dias: number[]; // dia da semana alvo, 0 = domingo … 6 = sábado
  periodo: PeriodoTarefa;
  caixaPode: boolean;
  permiteDupla: boolean;
}

export interface EquipeDiaAdicional {
  data: string; // YYYY-MM-DD
  ALMOCO: { ids: string[]; caixa: string | null };
  JANTAR: { ids: string[]; caixa: string | null };
}

export interface HistAdicional { data: string; tarefaId: string; funcionarioId: string; peso: number }

export interface AtribAdicional {
  tarefaId: string;
  ocorrencia: number; // índice do dia-alvo na lista de dias da tarefa
  diaAlvo: number;
  data: string;
  periodo: Periodo;
  nome: string;
  funcionarioId: string;
  peso: number;
  manual: boolean;
  aviso: string;
}

export interface PendenteAdicional { tarefaId: string; nome: string; diaAlvo: number; motivo: string }

const DOW_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function diaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}
/** posição na semana seg (0) … dom (6) */
const posSemana = (dow: number) => (dow + 6) % 7;

export function minimoEquipe(t: Pick<TarefaAdicional, "permiteDupla">): number {
  return t.permiteDupla ? 2 : 3;
}

/** Quem pode fazer a tarefa num período (o caixa sai quando a tarefa não é para ele). */
export function elegiveisTarefa(t: Pick<TarefaAdicional, "caixaPode">, equipe: { ids: string[]; caixa: string | null }): string[] {
  return t.caixaPode ? equipe.ids : equipe.ids.filter((id) => id !== equipe.caixa);
}

function periodosDe(t: TarefaAdicional, data: string): Periodo[] {
  const dow = diaSemana(data);
  const almoco = dow >= 1 && dow <= 5; // não há almoço sáb/dom
  if (t.periodo === "ALMOCO") return almoco ? ["ALMOCO"] : [];
  if (t.periodo === "JANTAR") return ["JANTAR"];
  return almoco ? ["ALMOCO", "JANTAR"] : ["JANTAR"];
}

/**
 * Distribui as tarefas adicionais de uma semana (7 dias, seg–dom).
 * `historico`: tarefas adicionais dos ~30 dias anteriores à semana.
 * `cargaLimpeza`: peso de limpeza de cada pessoa no dia ("data|id").
 * `fixas`: ajustes manuais da semana — mantidos se a pessoa ainda está na equipe daquele período.
 */
export function distribuirSemana(
  tarefas: TarefaAdicional[],
  semana: EquipeDiaAdicional[],
  historico: HistAdicional[],
  cargaLimpeza: Map<string, number>,
  fixas: AtribAdicional[] = [],
): { atribuicoes: AtribAdicional[]; pendentes: PendenteAdicional[] } {
  const atribuicoes: AtribAdicional[] = [];
  const pendentes: PendenteAdicional[] = [];
  const equipeDe = new Map(semana.map((d) => [d.data, d]));
  const feitos: HistAdicional[] = [...historico]; // cresce com o que é atribuído na semana

  const registrar = (a: AtribAdicional) => {
    atribuicoes.push(a);
    feitos.push({ data: a.data, tarefaId: a.tarefaId, funcionarioId: a.funcionarioId, peso: a.peso });
  };
  const adicionaisNoDia = (data: string) => atribuicoes.filter((a) => a.data === data).length;
  const adicionaisPessoaDia = (data: string, id: string) => atribuicoes.filter((a) => a.data === data && a.funcionarioId === id).length;
  const somaPeso = (id: string) => feitos.reduce((s, h) => s + (h.funcionarioId === id ? h.peso : 0), 0);
  const ultimoQueFez = (tarefaId: string, antesDe: string): string | null => {
    let melhor: HistAdicional | null = null;
    for (const h of feitos) if (h.tarefaId === tarefaId && h.data < antesDe && (!melhor || h.data > melhor.data)) melhor = h;
    return melhor?.funcionarioId ?? null;
  };

  // ocorrências: as mais pesadas primeiro (equilíbrio), cada tarefa na ordem dos seus dias
  const ocorrencias = tarefas
    .flatMap((t) => [...t.dias].sort((a, b) => posSemana(a) - posSemana(b)).map((dow, ocorrencia) => ({ t, dow, ocorrencia })))
    .sort((a, b) => b.t.peso - a.t.peso || a.t.nome.localeCompare(b.t.nome) || a.ocorrencia - b.ocorrencia);

  // ajustes manuais primeiro: entram na carga antes da distribuição automática
  const ocupadas = new Set<string>();
  for (const f of fixas) {
    const t = tarefas.find((x) => x.id === f.tarefaId);
    const e = equipeDe.get(f.data)?.[f.periodo];
    if (!t || !e || f.ocorrencia >= t.dias.length) continue;
    if (!e.ids.includes(f.funcionarioId)) continue; // o gestor pode escolher até o caixa
    registrar({ ...f, nome: t.nome, manual: true });
    ocupadas.add(`${f.tarefaId}|${f.ocorrencia}`);
  }

  for (const { t, dow, ocorrencia } of ocorrencias) {
    if (ocupadas.has(`${t.id}|${ocorrencia}`)) continue;
    const diasUsados = new Set(atribuicoes.filter((a) => a.tarefaId === t.id).map((a) => a.data));
    const min = minimoEquipe(t);

    const candidatos = semana.flatMap((d) => periodosDe(t, d.data).map((periodo) => {
      const e = d[periodo];
      return {
        data: d.data, periodo, tamanho: e.ids.length, elegiveis: elegiveisTarefa(t, e),
        distancia: Math.abs(posSemana(diaSemana(d.data)) - posSemana(dow)),
        repetido: diasUsados.has(d.data),
      };
    })).filter((c) => c.elegiveis.length > 0);

    if (candidatos.length === 0) {
      pendentes.push({ tarefaId: t.id, nome: t.nome, diaAlvo: dow, motivo: t.caixaPode ? "ninguém escalado na semana" : "ninguém além do caixa escalado na semana" });
      continue;
    }
    candidatos.sort((a, b) =>
      Number(b.tamanho >= min) - Number(a.tamanho >= min) ||
      Number(a.repetido) - Number(b.repetido) ||
      a.distancia - b.distancia ||
      adicionaisNoDia(a.data) - adicionaisNoDia(b.data) ||
      b.tamanho - a.tamanho ||
      a.data.localeCompare(b.data) ||
      (a.periodo === "ALMOCO" ? -1 : 1),
    );
    const c = candidatos[0];

    const ultimo = ultimoQueFez(t.id, c.data);
    const score = (id: string) => somaPeso(id) + 0.5 * (cargaLimpeza.get(`${c.data}|${id}`) ?? 0);
    const pessoa = [...c.elegiveis].sort((a, b) =>
      Number(a === ultimo) - Number(b === ultimo) ||
      adicionaisPessoaDia(c.data, a) - adicionaisPessoaDia(c.data, b) ||
      score(a) - score(b) ||
      a.localeCompare(b),
    )[0];

    const aviso = c.tamanho < min
      ? `Nenhum dia com equipe de ${min}+ no ${c.periodo === "ALMOCO" ? "almoço" : "jantar"} — ficou com ${c.tamanho} pessoa(s) (alvo: ${DOW_CURTO[dow]})`
      : "";
    registrar({
      tarefaId: t.id, ocorrencia, diaAlvo: dow, data: c.data, periodo: c.periodo, nome: t.nome,
      funcionarioId: pessoa, peso: t.peso, manual: false, aviso,
    });
  }
  return { atribuicoes, pendentes };
}
