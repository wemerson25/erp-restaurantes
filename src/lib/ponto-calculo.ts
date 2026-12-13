// Motor único de cálculo de ponto — usado por toda importação/edição/recálculo,
// pra não duplicar a lógica em cada rota.
//
// Regras (validadas contra o relatório dia-a-dia do Secullum de maio/2026 da Raquel):
// - Carga/Normais/Faltas: comparação do TOTAL trabalhado no dia contra o TOTAL
//   previsto no dia (sem compensação entre dias, sem saldo negativo).
// - Extras: comparados POR PERÍODO (cada um dos até 3 intervalos batidos contra o
//   mesmo intervalo agendado) e SOMADOS sem net entre períodos — um período que
//   passou do horário gera extra mesmo que outro período do mesmo dia tenha ficado
//   devendo. Isso é diferente de "trabalhado total − carga total": um atraso de
//   4 minutos num intervalo não abate a hora extra feita em outro intervalo.
// - Feriado e folga prevista zeram a carga do dia inteiro (tudo vira extra).
// - Hora noturna (22h–05h): NOT/EXNOT mostram a duração real (sem fator de
//   redução) dividida entre a parte normal e a parte extra de cada período.

export type PunchSet = {
  entrada?: Date | null;
  saida1?: Date | null;
  entrada2?: Date | null;
  saidaAlmoco?: Date | null;
  retornoAlmoco?: Date | null;
  saida?: Date | null;
};

/** Horário agendado do dia — mesmo formato do HorarioTrabalhoDia. */
export type HorarioAgendado = {
  entrada1?: string | null; saida1?: string | null;
  entrada2?: string | null; saida2?: string | null;
  entrada3?: string | null; saida3?: string | null;
};

export type ContextoDia = {
  isFolga: boolean;
  isFeriado: boolean;
  isAtestado: boolean;
};

export type ResultadoDia = {
  horasTrabalhadas: number;
  carga: number;
  horasNormais: number;
  horasExtras: number;
  horasFaltas: number;
  horasNoturnas: number;      // NOT — adicional noturno dentro da jornada normal
  horasExtraNoturnas: number; // EXNOT — adicional noturno dentro das horas extras
};

const JANELA_NOTURNA_INICIO = 22 * 60;      // 22:00, em minutos relativos à meia-noite da 1ª batida/agendamento do dia
const JANELA_NOTURNA_FIM = 24 * 60 + 5 * 60; // 05:00 do dia seguinte

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const ORDEM_CAMPOS: (keyof PunchSet)[] = ["entrada", "saida1", "entrada2", "saidaAlmoco", "retornoAlmoco", "saida"];

/**
 * Normaliza uma sequência de 6 horários (minuto-do-dia, ou null se ausente) pra minutos
 * absolutos, detectando virada de meia-noite comparando cada valor com o anterior (se
 * "voltou" no relógio, passou da meia-noite). Serve tanto pras batidas reais quanto pro
 * horário agendado — os dois passam pelo mesmo tratamento, então dão pares comparáveis.
 *
 * Não se ordena pelo valor absoluto bruto porque isso inverte batidas com data errada
 * gravada no banco (bug de importação: horário pós-meia-noite salvo com a data do início
 * do turno) — seguir a ORDEM DOS CAMPOS e só ajustar a virada de dia é mais robusto.
 */
function normalizarSequencia(minutosDoDia: (number | null)[]): (number | null)[] {
  let diasSomados = 0;
  let anterior: number | null = null;
  return minutosDoDia.map((m) => {
    if (m == null) return null;
    if (anterior !== null && m < anterior) diasSomados += 1;
    anterior = m;
    return diasSomados * 24 * 60 + m;
  });
}

function normalizarPunches(punches: PunchSet): (number | null)[] {
  const minutosDoDia = ORDEM_CAMPOS.map((c) => {
    const d = punches[c];
    return d ? d.getUTCHours() * 60 + d.getUTCMinutes() : null;
  });
  return normalizarSequencia(minutosDoDia);
}

function normalizarHorario(horario: HorarioAgendado): (number | null)[] {
  const campos = [horario.entrada1, horario.saida1, horario.entrada2, horario.saida2, horario.entrada3, horario.saida3];
  const minutosDoDia = campos.map((hhmm) => {
    if (!hhmm) return null;
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  });
  return normalizarSequencia(minutosDoDia);
}

/** Agrupa a sequência normalizada (6 valores) nos 3 períodos nomeados: [entrada,saída1], [entrada2,saídaAlmoço], [retornoAlmoço,saída]. */
function periodosNomeados(valores: (number | null)[]): ([number, number] | null)[] {
  const pares: [number, number][] = [[0, 1], [2, 3], [4, 5]];
  return pares.map(([i, j]) => {
    const a = valores[i], b = valores[j];
    return a != null && b != null ? [a, b] : null;
  });
}

/** Monta os pares (entrada,saída) do dia a partir das batidas presentes, ignorando a que período pertencem — usado só pro total trabalhado. */
function blocosDe(valores: (number | null)[]): [number, number][] {
  const presentes = valores.filter((v): v is number => v != null);
  const blocos: [number, number][] = [];
  for (let i = 0; i + 1 < presentes.length; i += 2) blocos.push([presentes[i], presentes[i + 1]]);
  return blocos;
}

function duracaoNoturna(bloco: [number, number]): number {
  const [ini, fim] = bloco;
  const a = Math.max(ini, JANELA_NOTURNA_INICIO);
  const b = Math.min(fim, JANELA_NOTURNA_FIM);
  return Math.max(0, b - a);
}

/**
 * Casa cada bloco realmente trabalhado com o período agendado de horário de início
 * mais próximo (sem repetir período). Não usa a posição do campo porque, quando o
 * colaborador pula um período do início do dia (ex.: falta a manhã e só trabalha à
 * noite), as batidas restantes "sobem" pros campos iniciais no banco — casar pela
 * posição compararia o trabalho da noite contra o período da manhã, errado.
 */
function casarComAgenda(blocos: [number, number][], periodosAgendados: ([number, number] | null)[]): (readonly [number, number] | null)[] {
  const disponiveis = periodosAgendados
    .map((p, idx) => (p ? { idx, p } : null))
    .filter((x): x is { idx: number; p: [number, number] } => x != null);
  const usados = new Set<number>();

  return blocos.map((bloco) => {
    let melhor: { idx: number; p: [number, number] } | null = null;
    let melhorDist = Infinity;
    for (const cand of disponiveis) {
      if (usados.has(cand.idx)) continue;
      const dist = Math.abs(bloco[0] - cand.p[0]);
      if (dist < melhorDist) { melhorDist = dist; melhor = cand; }
    }
    if (melhor) usados.add(melhor.idx);
    return melhor ? melhor.p : null;
  });
}

/**
 * Calcula o resultado de um único dia de ponto.
 * @param horario carga prevista do dia (em horas) e, quando disponível, os até 3 intervalos
 *                agendados — usados pra comparar cada período batido contra o mesmo período
 *                agendado. Sem os intervalos (colaborador sem Horário de Trabalho cadastrado),
 *                cai no modelo simples (trabalhado total vs. carga total).
 */
export function calcularDiaPonto(
  punches: PunchSet,
  horario: { cargaHoras: number } & HorarioAgendado,
  ctx: ContextoDia,
): ResultadoDia {
  const zeraCarga = ctx.isFolga || ctx.isFeriado || ctx.isAtestado;
  const carga = zeraCarga ? 0 : horario.cargaHoras;

  const punchesNorm = normalizarPunches(punches);
  const blocos = blocosDe(punchesNorm);
  const horasTrabalhadas = blocos.reduce((s, [a, b]) => s + (b - a), 0) / 60;

  let horasNormais: number, horasFaltas: number;
  if (ctx.isFolga || ctx.isFeriado) {
    horasNormais = 0;
    horasFaltas = 0;
  } else {
    horasNormais = Math.min(horasTrabalhadas, carga);
    horasFaltas = ctx.isAtestado ? 0 : Math.max(0, carga - horasTrabalhadas);
  }

  // Extras: só quando o dia é líquido positivo (trabalhou mais que a carga no total) —
  // um dia líquido negativo (faltou mais do que excedeu) não gera extra nenhum, mesmo
  // que algum período isolado tenha passado do horário. No dia líquido positivo, com
  // agenda por período disponível, soma o excedente de CADA período sem net entre eles
  // (um período que passou do horário gera extra mesmo que outro tenha ficado devendo).
  let horasExtras: number;
  if (ctx.isFolga || ctx.isFeriado) {
    horasExtras = horasTrabalhadas;
  } else if (horasTrabalhadas < carga) {
    horasExtras = 0;
  } else {
    const periodosAgendados = periodosNomeados(normalizarHorario(horario));
    const temAgenda = periodosAgendados.some((p) => p != null);

    if (temAgenda) {
      const blocosCasados = casarComAgenda(blocos, periodosAgendados);
      let extrasMin = 0;
      blocos.forEach((real, i) => {
        const agendado = blocosCasados[i];
        const durReal = real[1] - real[0];
        const durAgendada = agendado ? agendado[1] - agendado[0] : 0;
        extrasMin += Math.max(0, durReal - durAgendada);
      });
      horasExtras = round2(extrasMin / 60);
    } else {
      horasExtras = round2(horasTrabalhadas - carga);
    }
  }

  // NOT/EXNOT: consumo cronológico da carga do dia inteiro (períodos 1→2→3 em ordem) —
  // os minutos noturnos que caem antes de bater a carga contam pra NOT, os que caem
  // depois (já em hora extra) contam pra EXNOT. Duração real, sem fator de redução.
  let notMin = 0, exnotMin = 0;
  if (ctx.isFolga || ctx.isFeriado) {
    for (const bloco of blocos) exnotMin += duracaoNoturna(bloco);
  } else {
    let consumidoNormal = 0;
    const cargaMin = carga * 60;
    for (const bloco of blocos) {
      const dur = bloco[1] - bloco[0];
      const disponivel = Math.max(0, cargaMin - consumidoNormal);
      const parteNormal = Math.min(dur, disponivel);
      consumidoNormal += parteNormal;
      const normalFim = bloco[0] + parteNormal;
      if (normalFim > bloco[0]) notMin += duracaoNoturna([bloco[0], normalFim]);
      if (bloco[1] > normalFim) exnotMin += duracaoNoturna([normalFim, bloco[1]]);
    }
  }

  return {
    horasTrabalhadas: round2(horasTrabalhadas),
    carga: round2(carga),
    horasNormais: round2(horasNormais),
    horasExtras: round2(horasExtras),
    horasFaltas: round2(horasFaltas),
    horasNoturnas: round2(notMin / 60),
    horasExtraNoturnas: round2(exnotMin / 60),
  };
}
