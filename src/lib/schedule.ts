import { prisma } from "@/lib/prisma";

export const TOLERANCE_MINUTES = 10;

// Deck SteakHouse daily load: 7h20min every day
const DECK_HOURS = 7 + 20 / 60;

/** Returns the contractual daily work hours for a given restaurant and date. */
export function getCargaDiaria(restauranteNome: string, date: Date): number {
  if (/deck|steak/i.test(restauranteNome)) return DECK_HOURS;
  // Ykedin (Oriental, Capim Grosso, etc.): weekdays 8h, weekends 6h
  const day = date.getUTCDay();
  return day === 0 || day === 6 ? 6 : 8;
}

type DaySchedule = { entry: string; standardHours: number };

// Morning shift (Ykedin Oriental weekdays)
const MORNING:  DaySchedule = { entry: "11:00", standardHours: 8 };
// Evening shift — any employee whose entry is at or after 14:00
const EVENING:  DaySchedule = { entry: "17:30", standardHours: 7.33 };
// Weekend morning shift
const WEEKEND:  DaySchedule = { entry: "17:30", standardHours: 6 };

function getSchedule(date: Date, entrada?: Date): DaySchedule {
  if (entrada) {
    // Detect shift by actual entry hour (UTC)
    const hour = entrada.getUTCHours();
    if (hour >= 14) return EVENING;
  }
  const day = date.getUTCDay(); // 0=Sun, 6=Sat
  return day === 0 || day === 6 ? WEEKEND : MORNING;
}

export function detectOcorrencia(
  entrada: Date | undefined,
  date: Date,
  horasTrabalhadas: number,
  restauranteNome = ""
): string {
  if (!entrada) return "FALTA";

  const sched = getSchedule(date, entrada);
  const [eh, em] = sched.entry.split(":").map(Number);
  const expectedMin = eh * 60 + em;
  const actualMin   = entrada.getUTCHours() * 60 + entrada.getUTCMinutes();

  if (actualMin > expectedMin + TOLERANCE_MINUTES) return "ATRASO";

  // Use the restaurant's contractual daily load as the reference for early departure
  const carga = getCargaDiaria(restauranteNome, date);
  if (horasTrabalhadas > 0 && horasTrabalhadas < carga - 1) return "SAIDA_ANTECIPADA";
  return "NORMAL";
}

export type HorarioDoDia = {
  cargaHoras: number;
  entrada1?: string | null;
  saida1?: string | null;
  entrada2?: string | null;
  saida2?: string | null;
  entrada3?: string | null;
  saida3?: string | null;
};

/**
 * Busca a jornada prevista do colaborador pro dia, a partir do cadastro real
 * de Horário de Trabalho. Se o colaborador ainda não tem horário cadastrado,
 * cai no heurístico antigo (getCargaDiaria) pra não quebrar quem não foi migrado.
 */
export async function getHorarioDoDia(funcionarioId: string, data: Date): Promise<HorarioDoDia> {
  const diaSemana = data.getUTCDay();

  const funcionario = await prisma.funcionario.findUnique({
    where: { id: funcionarioId },
    select: { horarioTrabalhoId: true, restaurante: { select: { nome: true } } },
  });

  if (funcionario?.horarioTrabalhoId) {
    const dia = await prisma.horarioTrabalhoDia.findUnique({
      where: { horarioId_diaSemana: { horarioId: funcionario.horarioTrabalhoId, diaSemana } },
    });
    if (dia) {
      return {
        cargaHoras: dia.cargaMinutos / 60,
        entrada1: dia.entrada1, saida1: dia.saida1,
        entrada2: dia.entrada2, saida2: dia.saida2,
        entrada3: dia.entrada3, saida3: dia.saida3,
      };
    }
  }

  const restauranteNome = funcionario?.restaurante?.nome ?? "";
  return { cargaHoras: getCargaDiaria(restauranteNome, data) };
}

type HorarioTrabalhoDiaRow = {
  horarioId: string;
  diaSemana: number;
  entrada1: string | null; saida1: string | null;
  entrada2: string | null; saida2: string | null;
  entrada3: string | null; saida3: string | null;
  cargaMinutos: number;
};

/**
 * Cria um resolvedor de HorarioDoDia a partir de uma lista de HorarioTrabalhoDia já
 * carregada — evita 1 query por registro em rotas de importação em lote (Excel/AFD).
 */
export function criarResolvedorHorario(horarioDias: HorarioTrabalhoDiaRow[]) {
  const map = new Map(horarioDias.map((d) => [`${d.horarioId}|${d.diaSemana}`, d]));

  return function resolverHorario(
    funcionario: { horarioTrabalhoId: string | null; restaurante: { nome: string } },
    dataDate: Date,
  ): HorarioDoDia {
    if (funcionario.horarioTrabalhoId) {
      const dia = map.get(`${funcionario.horarioTrabalhoId}|${dataDate.getUTCDay()}`);
      if (dia) {
        return {
          cargaHoras: dia.cargaMinutos / 60,
          entrada1: dia.entrada1, saida1: dia.saida1,
          entrada2: dia.entrada2, saida2: dia.saida2,
          entrada3: dia.entrada3, saida3: dia.saida3,
        };
      }
    }
    return { cargaHoras: getCargaDiaria(funcionario.restaurante.nome, dataDate) };
  };
}

// Sum work blocks from a sorted punch array — handles midnight crossing
export function calcHoursFromPunches(punches: Date[]): number {
  let total = 0;
  for (let i = 0; i + 1 < punches.length; i += 2) {
    let diff = punches[i + 1].getTime() - punches[i].getTime();
    // If exit appears before entry in clock time, the exit is past midnight
    if (diff < 0) diff += 24 * 3_600_000;
    total += diff / 3_600_000;
  }
  return Math.max(0, Math.round(total * 100) / 100);
}
